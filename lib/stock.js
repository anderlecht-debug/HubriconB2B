/**
 * Stock (docs/build/STOCK.md): what each product sells, what's running low, and the order to send each supplier,
 * worked out from files a distributor already has, not from numbers the owner types and forgets.
 *
 * Steps 1 to 3 of the stock plan (2026-12-11, Hagen: "Build steps 1 to 3 now"):
 *
 *   productSales(rows, { asOf })                        -> [{ code, what, perWeek, ..., trend }]      step 1
 *   onHandNow({ sheet, bills, rows, asOf, now, came })  -> Map code -> { counted, received, sold, onHand }   step 2
 *   leadTimes(pos, { asOf, sheet })                     -> Map supplier -> { days, p90, sd, n, measured, ... }   step 3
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
 * count it starts from. What came in, and what is still to come, is lib/came.js's. A running-low line is an estimate and a shadow figure: an avoided stockout cannot be seen,
 * so it is never billed and never goes to the agent to be sealed. Pure: no DOM, no
 * storage, no network.
 */
import { parseCents, parseCsv, parseDate } from "./bank.js";
import { cameOf, nowOf } from "./came.js";
import { headingsRead } from "./importer.js";
import { dayNo, remembered } from "./firstrun.js";
import { lastDay } from "./last_day.js";
import { FAR, apart, crudeOf, muchMore, pastOf } from "./crude.js";
import { usedRows } from "./made_of.js";
import { centsEach } from "./unit_cost.js";
import { AMOUNTS } from "./order_amounts.js";
import { boxesOf, boxesSaid } from "./units.js";
import { packColumn, packQty, qtyOf, unitColumn, unitSaid } from "./unit_words.js";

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
const LONG = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }), said = (d) => LONG.format(new Date(`${d}T00:00:00Z`));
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
  const rows = [], unit = unitColumn(records[0].cells, records.slice(1).map((r) => r.cells), Object.values(cols));
  if (unit >= 0) cols.unit = unit;
  for (const rec of records.slice(1)) {
    const cell = (k) => (cols[k] == null ? "" : String(rec.cells[cols[k]] ?? "").trim());
    const code = cell("code") || cell("what");
    const { qty: onHand, unit: beside } = qtyOf(cell("onHand")), said = cell("unit") || beside;
    const day = cols.counted != null ? parseDate(cell("counted")) : counted;
    if (!code || onHand == null || !day) continue;
    rows.push({ line: rec.line, code, what: cell("what") || code, supplier: cell("supplier") ? cell("supplier").toUpperCase().replace(/\s+/g, " ") : null,
      onHand, counted: day, casePack: num(cell("casePack")), minOrder: num(cell("minOrder")), quotedLead: num(cell("quotedLead")), ...(said ? { unit: said.slice(0, 30) } : {}) });
  }
  return { rows, ...asRead(cols, records, rows), ask: rows.length ? null : "I found no line with a product and a count on it." };
}

// =========================================================== the purchase orders --
export const PO_NAMES = {
  po: ["pono", "ponumber", "purchaseorder", "purchaseorderno", "ordernumber", "orderno", "refnumber", "num", "no"],
  supplier: ["supplier", "vendor", "suppliername", "vendorname"],
  code: ["productcode", "itemcode", "sku", "itemno", "partno"],
  what: ["product", "item", "description", "itemdescription", "memo"],
  qty: ["qtyordered", "orderedqty", "quantityordered", "orderqty", "qty", "quantity", "units"],
  got: ["qtyreceived", "receivedqty", "quantityreceived", "receivedquantity", "qtyrecd", "recdqty", "qtyrcvd", "rcvdqty", "unitsreceived", "qtyrec", "qtyin", "qtyarrived", "recd", "rcvd"],
  rest: ["qtyoutstanding", "outstanding", "outstandingqty", "qtyopen", "openqty", "qtyremaining", "remaining", "remainingqty", "backordered", "qtybackordered", "backorderqty", "backorder", "qtydue", "balance", "balancedue"],
  state: ["status", "postatus", "orderstatus", "state"],
  ordered: ["orderdate", "ordered", "podate", "dateordered", "date", "txndate", "orderedon"],
  received: ["receiveddate", "received", "datereceived", "receivedon", "arrived", "arrivaldate", "deliverydate", "billdate"],
};

/** What a purchase order's status says: called off, all in, or closed with nothing more to come. */
const OFF = /^(cancel|void|deleted|rejected)/i, IN = /^(fully )?(received|complete|completed|closed|fulfilled|delivered|billed)$/i, SHUT = /^(closed|complete|completed|fulfilled|closed short|short closed)$/i;

/**
 * Purchase orders, one line a product: when it was ordered and, once it came, when it arrived. got: how many came, where the
 * file says and it is not simply all of them on the day given; canceled, shut: where its status says so; unit, pack: what it
 * is counted in (lib/units.js).
 */
const HOW_MANY_CAME = /^(?:qty|quantity|units?)?(?:received|receipt|receipts|recvd|recd|rcvd|rcd|rec|arrived|delivered|gotin|camein)(?:qty|quantity|units?|todate|sofar)?$/;
export function importPurchaseOrders(text) {
  const records = parseCsv(text);
  if (!records.length) return { rows: [], ask: "This file is empty." };
  const cols = columns(records[0].cells, PO_NAMES, ["po", "code", "supplier", "qty", "got", "rest", "state", "received", "ordered", "what"]);
  const said = (i) => records.slice(1).map((r) => String(r.cells[i] ?? "").trim()).filter(Boolean), isQty = (i) => { const xs = said(i); return xs.length > 0 && !xs.some((x) => parseDate(x)) && xs.filter((x) => qtyOf(x).qty != null).length * 2 > xs.length; };
  // "Received" holds a day in one system and how many in another: its own values say which
  if (cols.received != null && isQty(cols.received)) {
    if (cols.got == null) cols.got = cols.received;
    const h = records[0].cells.map(norm), day = PO_NAMES.received.map((x) => h.indexOf(x)).find((i) => i >= 0 && !Object.values(cols).includes(i));
    if (day >= 0) cols.received = day; else delete cols.received;
  }
  for (const k of ["got", "rest"]) if (cols[k] != null && said(cols[k]).length && !isQty(cols[k])) { if (k === "got" && cols.received == null) cols.received = cols.got; delete cols[k]; }
  // and "Ordered" beside "Order Date" is how many
  if (cols.qty == null) { const many = records[0].cells.findIndex((h, i) => norm(h) === "ordered" && cols.ordered !== i && isQty(i)); if (many >= 0) cols.qty = many; }
  // the day in one column and how many in the one beside it: "Received" next to "Received Date"
  if (cols.got == null) { const many = records[0].cells.findIndex((h, i) => HOW_MANY_CAME.test(norm(h)) && !Object.values(cols).includes(i) && isQty(i)); if (many >= 0) cols.got = many; }
  const unit = unitColumn(records[0].cells, records.slice(1).map((r) => r.cells), Object.values(cols)), pack = packColumn(records[0].cells, [...Object.values(cols), unit]);
  if (unit >= 0) cols.unit = unit;
  if (pack >= 0) cols.pack = pack;
  const missing = [];
  if (cols.supplier == null) missing.push("the supplier");
  if (cols.ordered == null) missing.push("the day you ordered");
  if (cols.received == null && cols.got == null && cols.rest == null) missing.push("the day it arrived");
  if (missing.length) return { rows: [], ask: `I can't read these purchase orders yet. I need ${listed(missing)} on each line.` };
  const rows = [];
  for (const rec of records.slice(1)) {
    const cell = (k) => (cols[k] == null ? "" : String(rec.cells[cols[k]] ?? "").trim());
    const ordered = parseDate(cell("ordered"));
    if (!ordered || !cell("supplier")) continue;
    const { qty, unit: beside } = qtyOf(cell("qty")), counted = qtyOf(cell("got")).qty, left = qtyOf(cell("rest")).qty, one = cell("unit") || beside, per = packQty(cell("pack")), state = cell("state");
    let received = parseDate(cell("received")) || null, got = counted ?? (left != null && qty > 0 ? Math.max(0, qty - left) : null);
    // "Closed" with no day and no number: all of it is in, on a day the file doesn't give
    if (got == null && !received && IN.test(state)) got = qty;
    // a day beside none received is the day it is promised for
    if (got === 0 && received) received = null;
    rows.push({ line: rec.line, po: cell("po") || null, supplier: cell("supplier").toUpperCase().replace(/\s+/g, " "), code: cell("code") || null,
      what: cell("what") || cell("code"), qty, ordered, received, ...(got == null || (received && got === qty) ? {} : { got }), ...(OFF.test(state) ? { canceled: ordered } : {}), ...(SHUT.test(state) ? { shut: true } : {}), ...(one ? { unit: one.slice(0, 30) } : {}), ...(per ? { pack: per } : {}) });
  }
  rows.sort((a, b) => (a.ordered < b.ordered ? -1 : a.ordered > b.ordered ? 1 : 0));
  return { rows, ...asRead(cols, records, rows), ask: rows.length ? null : "I found no purchase order line with a supplier and an order date." };
}

// ================================================================ step 1: sales --
/**
 * What each product sells, and to whom, from the invoice lines alone. Units where the file has a quantity,
 * else dollars. perWeek and spreadWeek over the last `beforeWeeks` + `recentWeeks` weeks; perDay and sdDay the
 * same weeks by day, zero days counted, which is what the reorder maths needs. The pace is over the days it has been
 * sold (paceDays): never more than the file covers, from its first sale where that is new (since), and without a long
 * gap it came back from (gap: { from, to }), since a shelf that stood empty or an item not yet sold is no slow week.
 * One not sold for 4 weeks before the last 4 is called neither faster nor slower.
 * ahead(days): what it sold over that many days after this one last year (never under 6 weeks), against the 16 weeks before
 * them, where that is far off (seasonOf). A copy of a product leaves it out. ahead.lastYear(from, to): how many it sold last
 * year from that many days after this one to that many, or null where the file doesn't go back a year.
 */
export function productSales(rows, { asOf = null } = {}) {
  const end = asOf ?? lastDay(rows);
  return keptSales(rows, [end], () => salesOn(rows, end)).map((p) => Object.defineProperty({ ...p, top: p.top.map((t) => ({ ...t })), lines: [...p.lines] }, "ahead", { value: p.ahead, enumerable: false }));
}
const keptSales = remembered();

/** Days without a sale that may be a gap and not its rhythm: this many, and this many times its middle days between sales. Past surely, times the average of its others, they are one. Under this many days of sales it has no rhythm. */
const GAP = { days: 21, times: 5, surely: 6, sales: 6 };
/** Never sold in this many times its days between sales since the file began: it may be new, and past the second it is, once it has sold often enough to have a rhythm. */
const NEW = { maybe: 2, surely: 6, times: 20 };
/** An item new to the file is paced over at least this many days: a whole week, so a weekend is in it. */
const LEAST = 7;
/**
 * The weeks ahead read off last year, as many as an order has to last and never under 6, beside the 16 before them. They are a
 * season where they are off by this much. Off by more than clear times what those weeks swing by themselves, the line is one to check;
 * by less, the item is named on the card. beyond: the same for a change of pace; most: as far ahead as is read; before: the fewest weeks before them to set them beside.
 */
const SEASON = { weeks: 6, most: 40, off: 1.15, beyond: 2, clear: 2.5, before: 4 };
/** Last year's sales of the days an order lasts, or of the 6 weeks after it, at this many times what sells now: named on the card. */
const COMING = 3;
/** The days a file has to go back before last year's same weeks can be read off it. */
export const SEASON_DAYS = 364 + SEASON.before * 7;

function salesOn(rows, end) {
  const endDay = dayNo(end);
  const T = RULES.PRODUCT_TREND;
  const span = (T.recentWeeks + T.beforeWeeks) * 7, yearTo = 364 - SEASON.most * 7, yearFrom = 364 + span;
  const by = new Map(), counted = new Set();
  for (const r of rows) if (r.qty) counted.add(r.code ?? r.what);
  for (const r of rows) {
    const code = r.code ?? r.what;
    if (!code || r.when > end) continue;
    const ago = endDay - dayNo(r.when);
    let x = by.get(code);
    if (!x) by.set(code, x = { code, what: r.what, units: counted.has(code), days: new Map(), weeks: new Array(T.recentWeeks + T.beforeWeeks).fill(0), accounts: new Map(), last: r.when, first: Infinity, before: -Infinity, sold: new Set(), year: null, born: r.when, lines: [], cents: 0 });
    // an item sold by the unit has no units on a line that gives none
    const amount = x.units ? r.qty ?? 0 : r.cents / 100;
    if (ago < span) {
      x.weeks[Math.floor(ago / 7)] += amount;
      x.days.set(r.when, (x.days.get(r.when) ?? 0) + amount);
      x.accounts.set(r.who, (x.accounts.get(r.who) ?? 0) + amount);
      x.cents += r.cents;
      x.lines.push(r.line);
    }
    if (ago >= yearTo && ago < yearFrom) (x.year ??= new Array(yearFrom - yearTo).fill(0))[ago - yearTo] += amount;
    if (r.when < x.born) x.born = r.when;
    if (amount > 0) { const d = endDay - ago; if (d < x.first) x.first = d; if (ago < span) x.sold.add(d); else if (d > x.before) x.before = d; }
    if (amount > 0 && (!x.went || r.when > x.last)) { x.last = r.when; x.went = true; }   // one sent back is not one sold
    x.what = r.what || x.what;
  }
  // The pace is over the days the file covers, never more: a file of 2 weeks divided by 16 weeks reads one-eighth the pace.
  const first = rows.reduce((m, r) => (r.when && r.when <= end && (!m || r.when < m) ? r.when : m), "");
  const covered = first ? Math.max(1, Math.min(span, endDay - dayNo(first) + 1)) : span;
  const out = [], history = first ? endDay - dayNo(first) + 1 : 0;
  for (const x of by.values()) {
    const at = soldOver(x, endDay, covered), recentDays = Math.min(at.days, T.recentWeeks * 7, at.gap?.out ? endDay - dayNo(at.gap.to) + 1 : Infinity), beforeDays = at.days - recentDays;
    const recent = sum(x.weeks.slice(0, T.recentWeeks)), before = x.weeks.slice(T.recentWeeks), all = sum(x.weeks);
    const perRecent = (recent * 7) / recentDays, perBefore = beforeDays > 0 ? (sum(before) * 7) / beforeDays : 0;
    const weeksSold = before.filter((w) => w > 0).length;
    const quiet = endDay - dayNo(x.last);
    // sold for under 4 weeks before the last 4: there is nothing yet to call it faster or slower than
    const known = beforeDays >= 28 || covered === span && !at.since && !at.gap?.out;
    const trend = quiet >= T.stoppedDays && weeksSold >= T.minWeeksSold ? "stopped"
      : !known ? "steady"
      : perBefore > 0 && perRecent >= perBefore * T.rose ? "faster"
      : perBefore > 0 && perRecent < perBefore * T.fell ? "slower" : "steady";
    // the spread of its days, the ones it sold nothing on counted
    const perDay = all / at.days, squares = [...x.days.values()].reduce((t, v) => t + (v - perDay) ** 2, 0) + (at.days - Math.min(at.days, x.days.size)) * perDay ** 2;
    const total = sum([...x.accounts.values()]);
    const top = [...x.accounts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([who, n]) => ({ who, share: total ? n / total : 0 }));
    out.push({ code: x.code, what: x.what, unit: x.units ? "units" : "dollars", perWeek: perDay * 7, spreadWeek: sd(x.weeks.slice(0, Math.ceil(at.days / 7))), perDay, sdDay: at.days < 2 ? 0 : Math.sqrt(squares / (at.days - 1)), paceDays: at.days,
      since: at.since, surely: at.surely, gap: at.gap, quietDays: at.quiet, times: x.sold.size, newDays: x.before === -Infinity ? Math.max(Math.min(LEAST, covered), quiet + 1) : null, before: x.before === -Infinity ? null : isoOf(x.before), newPace: x.before === -Infinity ? all / Math.max(Math.min(LEAST, covered), quiet + 1) : null, wholePace: all / covered, season: seasonOf(x, history, SEASON.weeks * 7), ahead: Object.assign((days) => seasonOf(x, history, days), { lastYear: (from, to) => (history < 364 ? null : x.year ? sum(x.year.slice(Math.max(0, SEASON.most * 7 - Math.min(to, SEASON.most * 7)), SEASON.most * 7 - from)) : 0) }), recentPerWeek: perRecent, beforePerWeek: perBefore, trend, lastSold: x.last, accounts: x.accounts.size, top, cents: x.cents, lines: x.lines });
  }
  return out.sort((a, b) => b.cents - a.cents || (a.code < b.code ? -1 : 1));
}

/** The days of the window an item was there to be sold: { days, since, gap, quiet }. */
function soldOver(x, endDay, covered) {
  const from = endDay - covered + 1, sold = [...x.sold].sort((a, b) => a - b), whole = { days: covered, since: null, surely: false, gap: null, quiet: 0 };
  // one sale has no rhythm to read a gap by
  if (sold.length < 2) return whole;
  const gaps = sold.slice(1).map((d, i) => d - sold[i]), usual = median(gaps), long = (d) => sold.length >= GAP.sales && d >= GAP.days && d >= GAP.times * usual;
  let days = covered, since = null, surely = false, gap = null;
  const lead = sold[0] - from;
  if (x.before === -Infinity) {
    // never sold before: new where the file goes back well past its first sale
    const apart = (sold.at(-1) - sold[0]) / gaps.length;
    if (lead >= 7 && lead > NEW.maybe * apart) { days = endDay - sold[0] + 1; since = isoOf(sold[0]); surely = lead > NEW.surely * apart && sold.length >= NEW.times; }
  } else if (long(sold[0] - x.before) && lead > 0) {
    // the one it came into these weeks from is held to the same rule: customers who all order once a month leave three weeks empty every month
    const out = sold[0] - x.before >= (GAP.surely * sum(gaps)) / gaps.length;
    if (out) days -= lead;
    gap = { from: isoOf(x.before), to: isoOf(sold[0]), days: lead, out };
  }
  // a long time without a sale is left out where it is far past its rhythm; under that it stays in, and is said
  gaps.forEach((g, i) => {
    if (!long(g)) return;
    const others = (sum(gaps) - g) / Math.max(1, gaps.length - 1), out = g >= GAP.surely * others;
    if (out) days -= g - 1;
    if (!gap || out || !gap.out) gap = { from: isoOf(sold[i]), to: isoOf(sold[i + 1]), days: g - 1, out };
  });
  const quiet = endDay - sold.at(-1);
  return { days: Math.max(days, Math.min(LEAST, covered)), since, surely, gap, quiet: long(quiet) ? quiet : 0 };
}

/**
 * The days to come as last year had them, as many as asked (never under 6 weeks), beside the 16 weeks before: { times, more,
 * perDay, sure, days, paces } where they were far off, else null. sure: further off than its weeks swing by themselves, which
 * is what tells a season from an item bought in lumps. paces(d): what it sold a day over the first d of them, as a share of
 * the weeks before (or a day itself, where none sold then), so an order that has to last longer sees more of it. history: how
 * far back the file goes, which has to hold those weeks and some before them. What sold in those weeks alone is a season too,
 * unless it was new then.
 */
function seasonOf({ year, born, last }, history, ask) {
  const ahead = Math.min(SEASON.most * 7, Math.max(SEASON.weeks * 7, Math.round(ask))), at = SEASON.most * 7, weeks = Math.floor(Math.min(history - 364, year ? year.length - at : 0) / 7);
  if (!year || weeks < SEASON.before) return null;
  // year[at - 1] is the day a year before tomorrow, and year[at] the one a year before today
  const next = (d) => { let t = 0; for (let i = 1; i <= d; i++) t += year[at - i]; return t; }, was = Array.from({ length: weeks }, (_, w) => { let t = 0; for (let i = 0; i < 7; i++) t += year[at + w * 7 + i]; return t; });
  const b = mean(was), a = (next(ahead) / ahead) * 7;
  if (!(a > 0 || b > 0)) return null;
  // first sold in the weeks to come last year and sold ever since: it was new, and that is no season
  if (!(b > 0) && dayNo(last) - dayNo(born) > 300) return null;
  const noise = Math.sqrt((was.reduce((t, w) => t + (w - b) ** 2, 0) / (was.length - 1)) * (7 / ahead + 1 / was.length)), more = a > b;
  if (!(more ? a >= b * SEASON.off : a * SEASON.off <= b)) return null;
  // a function on it is no part of a copy
  return Object.defineProperty({ times: b > 0 ? a / b : null, more, perDay: a / 7, sure: Math.abs(a - b) >= SEASON.clear * noise, days: ahead }, "paces", { value: (d) => { const n = Math.max(1, Math.min(ahead, Math.round(d))); return b > 0 ? next(n) / n / (b / 7) : next(n) / n; } });
}

/** The plain sentence for a product's trend, or null when it is steady. */
export function trendSaid(p) {
  const n = (v) => (p.unit === "units" ? `${Math.round(v)} a week` : `$${Math.round(v).toLocaleString("en-US")} a week`);
  if (p.trend === "stopped") return `${p.what} hasn't sold since ${said(p.lastSold)}. It sold most weeks before that.`;
  if (p.trend === "faster") return `${p.what} is selling faster: ${n(p.recentPerWeek)} over the last 4 weeks, against ${n(p.beforePerWeek)} before.`;
  if (p.trend === "slower") return `${p.what} is selling slower: ${n(p.recentPerWeek)} over the last 4 weeks, against ${n(p.beforePerWeek)} before.`;
  return null;
}

// ============================================================= step 2: on hand --
/** Counts no further apart than this may be two shelves of one count. */
const TWO_DAYS = 7;
/**
 * On hand: each product's last count (taken at the end of its day), plus what came in after it, less what the invoices
 * sent out after it. The lines of one count day are added up, since an item can stand on two shelves; a later count takes
 * an earlier one's place. now: the real day, to which what came in is known; the sales are known to asOf. came: what came
 * in as lib/came.js reads it, else every bill that is no credit. A product never counted has no reading.
 */
export function onHandNow({ sheet = [], bills = [], rows = [], asOf = null, now = null, came = null } = {}) {
  const end = asOf ?? lastDay(rows), latest = now && now > end ? now : end, last = new Map(), out = new Map(), idOf = (s) => s.item ?? s.code;
  for (const s of sheet) if (s.counted <= latest && (!last.has(idOf(s)) || s.counted > last.get(idOf(s)).counted)) last.set(idOf(s), s);
  const lines = byKey(sheet.filter((s) => s.counted === last.get(idOf(s))?.counted), idOf), older = byKey(sheet.filter((s) => s.counted < last.get(idOf(s))?.counted && dayNo(last.get(idOf(s)).counted) - dayNo(s.counted) <= TWO_DAYS), idOf), cameIn = came ?? byKey((bills ?? []).filter((b) => !b.credit).map((b) => ({ code: b.code, day: b.when, qty: b.qty ?? 0 })), (b) => b.code), wentOut = byKey(rows, (r) => r.code ?? r.what);
  for (const [code, s] of last) {
    const counted = sum(lines.get(code).map((l) => l.onHand)), received = sum((cameIn.get(code) ?? []).filter((b) => b.day > s.counted && b.day <= latest).map((b) => b.qty));
    const sold = sum((wentOut.get(code) ?? []).filter((r) => r.when > s.counted && r.when <= end).map((r) => r.qty ?? 0));
    // the count before it, a few days older, and what that one would have come to by now: two shelves done on two days look like this
    const past = older.get(code) ?? [], was = past.map((x) => x.counted).sort().at(-1), before = sum(past.filter((x) => x.counted === was).map((x) => x.onHand));
    const between = (d) => d > was && d <= s.counted, rolled = was ? before + sum((cameIn.get(code) ?? []).filter((b) => between(b.day)).map((b) => b.qty)) - sum((wentOut.get(code) ?? []).filter((r) => between(r.when)).map((r) => r.qty ?? 0)) : null;
    out.set(code, { code, earlier: was ? { day: was, onHand: before, rolled } : null, counted, countDay: s.counted, countLine: s.line, lines: lines.get(code), received, sold, onHand: counted + received - sold });
  }
  return out;
}

// ========================================================== step 3: lead times --
/**
 * Each supplier's lead time, measured from its received purchase orders (ordered to arrived, one per order, its
 * last `recentOrders`), and how often you order from it (the middle gap between order days). Under `minOrders`
 * received orders it falls back to the days the stock sheet quotes, and says so. How often is read from every order on
 * file, marked in or not. billed: Map of supplier to the days of its bills, where they and not the orders on file say how
 * often it is ordered from. now: the real day: an order placed after the last invoice is on its way too.
 */
export function leadTimes(pos = [], { asOf = null, now = null, sheet = [], told = null, billed = null } = {}) {
  const L = RULES.LEAD_TIME;
  const end = [asOf ?? pos.reduce((m, p) => (p.received && p.received > m ? p.received : m), ""), now ?? ""].sort().at(-1);
  const quoted = new Map();
  for (const s of sheet) if (s.supplier && s.quotedLead != null) quoted.set(s.supplier, s.quotedLead);
  for (const [sup, days] of told ?? []) quoted.set(sup, days);
  const bySup = new Map();
  for (const p of pos) {
    // an order made in Hubris counts from the files' last day, which can be days before the day it was made (lib/made_orders.js)
    if ((p.since ?? p.ordered) > end) continue;
    const k = p.po ?? `${p.ordered}|${p.received ?? ""}`;
    const x = bySup.get(p.supplier) ?? { orders: new Map(), open: [], often: [] };
    // how often they are ordered from is in every order placed, whether or not anyone marked it in
    x.often.push(p.ordered);
    // made in Hubris it arrives by its bill, and marked in here it has the day somebody said so: neither is the day it came, so it teaches no lead time
    if ((p.made || p.mark) && p.received) { bySup.set(p.supplier, x); continue; }
    // one a bill covers has come, though nobody marked it in; the bill's day teaches no lead time either
    if (!p.received && p.to_come === 0) { bySup.set(p.supplier, x); continue; }
    // marked in before it was ordered is a slip of the pen
    if (p.received && p.received < p.ordered) { bySup.set(p.supplier, x); continue; }
    if (p.received && p.received <= end) x.orders.set(k, { ordered: p.ordered, received: p.received, lines: [...(x.orders.get(k)?.lines ?? []), p.line] });
    // one that should have come long ago is not relied on: it would hide what is running out
    else if (!p.lapsed) x.open.push(p);
    bySup.set(p.supplier, x);
  }
  const out = new Map();
  for (const sup of new Set([...bySup.keys(), ...quoted.keys(), ...(billed?.keys() ?? [])])) {
    const x = bySup.get(sup) ?? { orders: new Map(), open: [], often: [] };
    const orders = [...x.orders.values()].sort((a, b) => (a.received < b.received ? -1 : 1)).slice(-L.recentOrders);
    const days = orders.map((o) => dayNo(o.received) - dayNo(o.ordered));
    const orderDays = [...new Set(billed?.get(sup) ?? x.often)].sort();
    const gaps = orderDays.slice(1).map((d, i) => dayNo(d) - dayNo(orderDays[i]));
    const measured = days.length >= L.minOrders;
    const q = quoted.get(sup) ?? null;
    out.set(sup, { supplier: sup, measured, n: days.length, days: measured ? median(days) : q, sd: measured ? sd(days) : 0, p90: measured ? quantile(days, 0.9) : q,
      quoted: q, reviewDays: gaps.length >= 2 ? median(gaps) : 7, gaps: gaps.length, open: x.open, lines: orders.flatMap((o) => o.lines) });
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
/** A pack can be part of a unit: a quantity is kept to a thousandth, which is what the order box takes. */
const roundUp = (q, pack) => (pack && pack > 1 ? Math.round(Math.ceil(q / pack) * pack * 1e3) / 1e3 : Math.ceil(q));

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
 * now: the real day. What came in and what is on order are known to it, and the sales only to asOf, so both levels last
 * the days since as well. Past OLD_DAYS of them no quantity is given. told: Map of supplier to the days the owner typed. setBy: Map of item to
 * the supplier the owner set. came: what lib/came.js read of the same files; without it, it is read here.
 *
 * A product at or under its reorder point is running low, and joins its supplier's draft order: up to the level,
 * rounded up to the case pack, then to the minimum order. Each draft is for the owner to send himself.
 *
 * Each counted product also says: open, the orders of it still to come, each with the day it was due and whether it is
 * overdue; dry, the day the shelf is empty with what is on its way arriving when it usually would (one overdue by more than
 * a week is not waited for), and unless, the bill that says otherwise; again, what to order with those left out; and check,
 * the one thing the files leave open that would change the order most, where it would change it enough to matter:
 * { id, says, look, blank }. Where nothing is ordered it is what would have it ordered. blank: what the number needs is
 * not in the files (more went out than ever came in, one sale ever, a few days of sales, an order with no quantity, sales
 * more than OLD_DAYS old), so orderQty is null and check says what is missing. about: where nothing else is asked, the one
 * thing known of that could change the order by less than that. It is said quietly, and never left out.
 */
export const OLD_DAYS = 14;
/** Days past the supplier's usual before an order on its way is called overdue. */
export const NEVER = 7;
/** An open order nobody marked in or billed in a year is not waited for (lib/flow.js says those apart). */
const FORGOTTEN = 365;
/** What a doubt could change is said a little before it would. */
const NEARLY = 1.05;
/**
 * The one rule for every mark: the order is worked out both ways, with and without what the files leave open, and the line is
 * marked where the two are at least this share of the order and at least one case apart. Under that nobody would order otherwise.
 */
export const MUCH = 0.25;
/** Fewer orders than this to go by, and how often they are ordered from is a guess. */
const FEW_ORDERS = 3;
/** Two counts a few days apart that differ by more than this share, past what came and went between, may be two shelves. */
const OTHER_SHELF = 0.25;
/** Days since its first sale an item needs before a pace is read off them at all: a working week. */
const FEW = 5;
/** Two counts this few days apart are one count taken over two days as often as a second one. */
const SAME_COUNT = 3;
/** This many items on two lines of one count, and two shelves are how they count. */
const SHELVES = 3;
/** One line at least this share of the other may be the same shelf counted again, however many items have two. */
const RECOUNT = 0.55;
/** A part of an order billed this soon before a count may have come after it. */
const BILL_FIRST = 3;
/** An item sold out for longer than this may well have been dropped. */
const STALE = 56;
/** Goods sent back this soon after a count may have been gone when it was made, and an item sold for less than this is new. */
const NEAR_COUNT = 14, NEW_DAYS = 56;
const SHORT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }), short = (d) => SHORT.format(new Date(`${d}T00:00:00Z`));
const n0 = (x) => Math.round(x).toLocaleString("en-US");
/** A week's sales as said: to a tenth where a whole number would hide the difference. */
const rate = (x) => (x < 10 ? Math.round(x * 10) / 10 : Math.round(x)).toLocaleString("en-US");
const count = (x, one) => `${n0(x)} ${one}${x === 1 ? "" : "s"}`;
const times = (x) => `${(Math.round(x * 10) / 10).toLocaleString("en-US")} times`;

/** Known of, and seldom to be put right by looking: said quietly on what is ordered, however much it could move. */
const QUIETLY = new Set(["new", "open", "bill_days", "maybe_in"]);
/** Seldom so, and seldom to be put right by looking: on the line only where the order would be TWICE it, or half. */
const LARGELY = new Set(["back", "part", "pace", "who", "shelf", "credit", "billed"]);
/** Goods that may be counted twice are said on the line where the order without them is this many times the one shown. */
const TWICE = 2;

/**
 * What the files can't tell about one item: { id, says, look, less, sold, pace, must }, so a number that rests on a guess never
 * looks certain. less: how many fewer there would be if it went the other way (under 0 more, NaN no telling); sold: how many
 * more were sold; pace: what it would sell a day; look: what to do about it; must: said whatever it would change; blank:
 * the files don't hold what the number needs, so none is given. That goes for every doubt that can't be put in figures
 * (less NaN, or -Infinity where there is only more than was counted).
 */
function doubtsOf(p, h, arrived, orders, others, { now, end, leads, wait, shelves, astray }) {
  const out = [], say = (id, says, look, { less = 0, pace = null, paces = null, must = false, blank = false, quiet = false, aside = false } = {}) => out.push({ id, says, look, less, sold: 0, pace, paces, must, blank, quiet, aside });
  const lag = dayNo(now) - dayNo(end);
  if (lag > OLD_DAYS) say("old", `Your newest sales are ${lag} days old, too old to order from.`, `Send your sales since ${short(end)}.`, { blank: true });
  if (h.onHand < 0) say("count", `${n0(-h.onHand)} more went out than the count and the bills put in.`, "Count it, or send the bill that is missing.", { blank: true });
  const old = p.since ? dayNo(end) - dayNo(p.since) + 1 : 0, wide = p.perDay + p.sdDay / Math.sqrt(p.paceDays);
  if (p.since && old < NEW_DAYS) say("new", `New: only ${old < 14 ? count(old, "day") : count(Math.floor(old / 7), "week")} of sales.`, old < FEW ? "Say how many you want." : "Say how fast you think it will sell.", { pace: wide, blank: old < FEW });
  else if (p.since && !p.surely) say("new", `First sold ${short(p.since)}, so it may be new. The number goes by the weeks since.`, "Look if it sold before.", { pace: p.wholePace });
  else if (p.times === 1 && p.newPace != null) say("once", `Sold only once, on ${short(p.lastSold)}, so there is no pace to go by.`, "Say how many you want on the shelf.", { pace: p.newPace, blank: p.before === null });
  if (p.gap?.out) say("back", `None sold between ${short(p.gap.from)} and ${short(p.gap.to)}. The number goes by the other weeks.`, "Look if you had none then.", { pace: (p.perDay * p.paceDays) / (p.paceDays + p.gap.days) });
  // aside: with an amount it is said in how that was worked out. On the line, on 49 of the tester's 3,000 shops, it saved 2
  else if (p.gap && p.paceDays - p.gap.days >= LEAST) { const pace = (p.perDay * p.paceDays) / (p.paceDays - p.gap.days); say("back", `None sold between ${short(p.gap.from)} and ${short(p.gap.to)}. If you had none then, it sells about ${rate(pace * 7)} a week and not ${rate(p.perWeek)}.`, "Look if you had none then.", { pace, aside: true }); }
  // with none left there was none to sell: no sign that it is not wanted any more, until it has been out for long
  const soldOut = h.onHand < Math.max(1, (p.perDay * p.paceDays) / Math.max(1, p.times)) && dayNo(end) - dayNo(p.lastSold) < STALE;
  if (!soldOut && p.trend === "stopped") say("stopped", `Not sold since ${short(p.lastSold)}, and it sold most weeks before.`, "Order it only if you still sell it.", { pace: 0 });
  else if (!soldOut && p.quietDays) say("quiet", `Not sold since ${short(p.lastSold)}, far longer than it usually goes.`, "Order it only if you still sell it.", { pace: 0 });
  if (p.season?.sure) { const w = `the ${Math.round(p.season.days / 7)} weeks after this`; say("season", p.season.times == null ? `Last year it sold about ${rate(p.season.perDay * 7)} a week in ${w}, and none before.` : p.season.more ? `Last year it sold ${times(p.season.times)} as much in ${w}.` : `Last year it slowed in ${w}, to ${Math.round(p.season.times * 100)}% of what it sold before.`, p.season.more ? "Order more if this year will be the same." : "Order fewer if this year will be the same.", { pace: p.season.times == null ? p.season.perDay : p.perDay * p.season.times, paces: p.season.times == null ? p.season.paces : (d) => p.perDay * p.season.paces(d) }); }
  // a change of pace no bigger than its days swing by themselves is no change
  const recent = RULES.PRODUCT_TREND.recentWeeks * 7, swing = p.sdDay * Math.sqrt(1 / recent + 1 / Math.max(1, p.paceDays - recent));
  if ((p.trend === "faster" || p.trend === "slower") && Math.abs(p.recentPerWeek - p.beforePerWeek) / 7 >= SEASON.beyond * swing) say("pace", `Selling ${p.trend}: ${rate(p.recentPerWeek)} a week over the last 4 weeks, ${rate(p.beforePerWeek)} before.`, p.trend === "faster" ? "Order more if that will last." : "Order fewer if that will last.", { pace: p.recentPerWeek / 7, quiet: Math.abs(p.recentPerWeek - p.beforePerWeek) / 7 < SEASON.clear * swing });
  // two lines of one day are two shelves, or a shelf counted again. Where many items have two, shelves are how they count
  if (h.lines.length > 1) {
    const all = h.lines.map((l) => n0(l.onHand));
    // a second count of a shelf comes out near the first
    const near = h.lines.some((l, i) => h.lines.some((m, j) => j < i && Math.min(l.onHand, m.onHand) >= RECOUNT * Math.max(l.onHand, m.onHand) && l.onHand > 0));
    say("count_twice", `Your count of ${short(h.countDay)} has it on ${h.lines.length} lines, ${all.slice(0, -1).join(", ")} and ${all.at(-1)}. They are added up.`, "Look if one is a second count of the same shelf.", { less: h.counted - h.lines.at(-1).onHand, quiet: shelves && !near });
  }
  if (h.earlier && (dayNo(h.countDay) - dayNo(h.earlier.day) <= SAME_COUNT || Math.abs(h.earlier.rolled - h.counted) > Math.max(1, OTHER_SHELF * Math.max(h.earlier.rolled, h.counted)))) say("count_twice", `Counted ${n0(h.earlier.onHand)} on ${short(h.earlier.day)} and ${n0(h.counted)} on ${short(h.countDay)}. Only the later one is used.`, "If they are two shelves, add them up.", { less: -Math.max(0, dayNo(h.countDay) - dayNo(h.earlier.day) <= SAME_COUNT ? h.earlier.onHand : h.earlier.rolled) });
  for (const a of arrived) {
    const o = a.order, name = o?.po ?? "Their order", usual = o ? leads.get(o.supplier) : null, due = o && usual?.days != null ? isoOf(dayNo(o.ordered) + usual.days) : null, bill = `billed ${short(a.day)}`;
    if (a.back) continue;
    if (!o) continue;
    if (a.short && a.day > h.countDay) say("part", `${name} was marked in on ${short(a.day)} and billed for ${n0(a.qty)} of ${n0(a.qty + a.short)}. ${n0(a.qty)} are counted.`, "Look how many came.", { less: -(a.billed && dayNo(a.day) - dayNo(a.billed) > SOONER ? a.qty + a.short : a.short) });
    if (a.marked || !due) continue;
    // only its bill says it came: a bill can come before the goods, or after them
    if (a.day <= h.countDay && due > h.countDay) say("billed", `${name} was ${bill}, before your count and sooner than they usually take. It is taken to have been on the shelf when you counted.`, "Look if it had come.", { less: -a.qty });
    else if (a.parts && a.day <= h.countDay && dayNo(h.countDay) - dayNo(a.day) <= BILL_FIRST) say("billed", `${n0(a.qty)} on ${name} were ${bill}, just before your count. They are taken to have been on the shelf when you counted.`, "Look if they had come.", { less: -a.qty });
    else if (a.day > h.countDay && dayNo(due) - eitherWay(usual) <= dayNo(h.countDay)) say("billed", `${name} was ${bill}, after your count, though it was due ${due <= h.countDay ? "before" : "close to"} it. ${n0(a.qty)} are added to your count.`, "Look if they were in when you counted.", { less: a.qty, quiet: dayNo(a.day) <= dayNo(due) + Math.max(SOONER, eitherWay(usual)) });
  }
  // still open though it should have been in before the count: what was counted may hold it
  for (const o of orders) if (o.qty > 0 && !(!o.made && dayNo(now) - dayNo(o.ordered) - (leads.get(o.supplier)?.days ?? wait) > NEVER)) {
    const usual = leads.get(o.supplier), due = usual?.days != null ? dayNo(o.ordered) + usual.days : Infinity;
    if (due - eitherWay(usual) <= dayNo(h.countDay)) say("maybe_in", `${o.po ?? "An order"} was due around ${short(isoOf(due))}, ${due < dayNo(h.countDay) ? "before" : "close to"} your count. Its ${n0(o.qty)} are counted as still to come.`, "Look if it is in already.", { less: o.qty });
  }
  // long overdue: still counted, and what is ordered now rests on it
  const over = orders.filter((o) => !o.made && o.qty > 0 && dayNo(now) - dayNo(o.ordered) - (leads.get(o.supplier)?.days ?? wait) > NEVER), all = sum(over.map((o) => o.qty));
  if (over.length) say("overdue", over.length === 1 ? `${n0(all)} ordered ${short(over[0].ordered)}${over[0].po ? ` on ${over[0].po}` : ""} ${all === 1 ? "is overdue, and still counts" : "are overdue, and still count"} as on order.` : `${n0(all)} on ${over.length} orders are overdue, and still count as on order.`, all === 1 ? "Order one more if it isn't coming." : "Order that many more if they aren't coming.", { less: all });
  for (const o of orders) if (!(o.qty > 0)) say("open", `${o.po ?? "An order"} of ${short(o.ordered)} gives no quantity, so it is not counted.`, "Look how many are coming.", { less: -Infinity });
  // an order of theirs dated on a day still to come: with few others, how often they are ordered from hangs on it
  for (const o of astray) say("astray", `${o.po ?? "An order of theirs"} is dated ${new Date(`${o.when}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}, so how often you order from them is worked out without it.`, o.few ? "Put its date right, or this may be too few to last until you next order." : "Put its date right.", { must: o.few, quiet: !o.few });
  for (const o of others) if (o.qty > 0) say("open", `${n0(o.qty)} on ${o.po ?? "an order"} from ${o.supplier}, ordered ${short(o.ordered)}, are not counted: they are not who you buy it from now.`, "Look if they are coming.", { less: -o.qty });
  return out;
}
/** Which two things disagree where the crude sum (lib/crude.js) is far from this one: how fast it sells, or how many there are. */
function farSaid(far, { have, pace }) {
  if (far.is === "gone") return { says: `Your count, your sales and what you paid them put about ${count(Math.round(far.lasts), "day")} of it on hand and on the way, and an order takes ${n0(far.lead)}.`, plain: "A second, rough sum of what came and what sold has it run out before an order today arrives.", look: "Look how many are left." };
  const apart = (a, b) => (a + 1) / (b + 1), sells = Math.abs(Math.log(apart(7 * far.aDay, 7 * pace))), there = Math.abs(Math.log(apart(far.there, have)));
  return sells > there ? { says: `This goes by ${rate(pace * 7)} sold a week, and the last 8 weeks come to ${rate(far.aDay * 7)}.`, look: "Look which is right before you go by it." }
    : { says: `This counts ${n0(have)} on hand and on the way. Your count, your sales and what you paid them come to about ${n0(far.there)}.`, plain: `This counts ${n0(have)} on hand and on the way. A second, rough sum of what came and what sold comes to far ${far.there < have ? "fewer" : "more"}.`, look: "Look at the quantities on their bills and orders." };
}
/** What the last guard says (lib/crude.js, muchMore): the two figures, and nothing else. */
function overSaid({ most = null, asks, paid = null, cents, whose }, box) {
  const usd = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`, many = (n) => (box ? boxesOf(n, unitSaid(box.word) ?? "box") : n0(n));
  const qty = most == null ? null : `The most you ever bought at once is ${many(most)}. This asks for ${many(asks)}.`, money = paid == null ? null : `The most ${whose === "its" ? "it" : "a bill of theirs"} ever came to${whose === "its" ? " on one bill" : ""} is ${usd(paid)}. This comes to ${usd(cents)}.`;
  return { says: qty ?? money, plain: qty ?? "This is several times the most you ever bought at once.", look: box ? `The likely cause is the box size: this goes by ${n0(box.n)} to a ${unitSaid(box.word) ?? "box"}. Look at one of their bills before you order it.` : "The likely cause is the box size: look if they bill it by the box, and how many are in one.", box: true };
}
const z95 = 1.645;
/** Days a bill comes before the goods are marked in, over which one for fewer may be for something else. */
const SOONER = 3;
/** How far back a count is held against what came and what sold, and how many lots it takes to tell. */
const BACK = 100, LOTS_SEEN = 3, TOO_FEW = 0.35;
/**
 * A count in another unit than the sales, or simply wrong: going back from what is there now by what came and what sold, how
 * many there were on the evening before each lot came. Fewer than none by half a lot, and more were there than the count
 * says, past the tenth that bills and sales drift apart by themselves; never under five lots and eight weeks of it, and nobody would have bought again. arrived: its lots, went: [day, qty].
 */
export function countFits(have, { arrived = [], went = [], today, pace }) {
  const lots = arrived.filter((a) => a.qty > 0 && !a.back && a.day <= today && dayNo(today) - dayNo(a.day) <= BACK), days = [...new Set(lots.map((a) => a.day))].sort(), first = went.reduce((m, [d]) => (d < m ? d : m), "9999");
  if (days.length < LOTS_SEEN || !(pace > 0)) return null;
  const lot = median(lots.map((a) => a.qty)), then = days.filter((d) => d > first).map((day) => { const came = sum(arrived.filter((a) => a.day >= day && a.day <= today).map((a) => a.qty)); return { day, n: have + sum(went.filter(([d]) => d >= day).map(([, q]) => q)) - came, came }; });
  if (!then.length) return null;
  const least = then.reduce((m, x) => (x.n < m.n ? x : m));
  if (least.n >= Math.max(5 * lot, 56 * pace)) return { over: least.n, lot };
  // buying a little more than is sold makes older evenings look emptier the further back they are: what that adds up to is taken off
  const back = then.reverse(), steps = back.flatMap((x, a) => back.slice(a + 1).map((y, b) => (y.n - x.n) / (b + 1))), slope = steps.length ? median(steps) : 0, level = median(back.map((x, a) => x.n - slope * a));
  return level < -TOO_FEW * Math.max(lot, 7 * pace) ? { short: -level, day: back[0].day } : null;
}
/** The fewest a count of cases can have come from: a shelf never under this many days' sales, and still bought for, is no shelf. */
const A_SHELF = 60;
/** How many are in a case where no file says, for one thing only: whether to ask if a count is in singles or in cases. */
const A_CASE = 12;
/** The fewest there were on any evening before goods came, going back from the count by what came and what sold; the count itself where nothing did. */
function leastBefore(h, { arrived, went }) {
  const to = h.countDay, days = [...new Set(arrived.filter((a) => a.qty > 0 && !a.back && a.day <= to).map((a) => a.day))], first = went.reduce((m, [d]) => (d < m ? d : m), "9999");
  return Math.min(h.counted, ...days.filter((d) => d > first).map((d) => h.counted + sum(went.filter(([x]) => x >= d && x <= to).map(([, q]) => q)) - sum(arrived.filter((a) => a.day >= d && a.day <= to).map((a) => a.qty))));
}
/** The three an amount rests on (docs/build/DOCUMENTS.md): the unit it is bought in, what is on the shelf, what is on its way. The first not known is the one said. */
const FIRST = ["unit", "shelf_unit", "way"];
/** How many days either way of their usual an order may come: as measured, else a fifth of what they quote. */
const eitherWay = (t) => (t?.days == null ? 0 : t.measured ? z95 * (t.sd || 0) : t.days / 5);

/** The days of the bills of each supplier whose orders are not kept, or fewer than half: what comes says how often it is ordered. */
function billDays(in_, orders) {
  const kept = byKey(orders, (o) => o.by), bills = byKey((in_.bills ?? []).filter((b) => b.by && b.qty > 0 && !b.credit && in_.unkept?.has(b.by) && !in_.lots?.has(b.by)), (b) => b.by);
  return new Map([...bills].map(([who, bs]) => [who, [...Map.groupBy(bs, (b) => b.bill ?? b).values()].map((l) => l.reduce((m, b) => (b.when < m ? b.when : m), l[0].when))]).filter(([who, ds]) => new Set(ds).size > Math.max(2, new Set((kept.get(who) ?? []).map((o) => o.ordered)).size)));
}

export function stock({ rows = [], bills = null, sheet = null, pos = null, asOf = null, now = null, lookDays = 0, told = null, setBy = null, came = null, used = [], file = "your invoices", sheetFile = "your stock count", posFile = "your purchase orders" } = {}) {
  const end = asOf ?? lastDay(rows), today = now && now > end ? now : end, in_ = came ?? cameOf({ rows, bills, sheet, pos }, end, today);
  const needs = [], sales = used.length ? [...in_.rows, ...used] : in_.rows, products = productSales(sales, { asOf: end }), counts = in_.sheet ?? [];
  if (!sheet?.length) needs.push("what's running low: a stock count, one line a product with how many you have and the day you counted");
  if (!bills?.length) needs.push("what came in since the count: supplier bills with a product code and a quantity");
  if (!pos?.length) needs.push("measured lead times: purchase orders with the day ordered and the day received");
  const z = RULES.RUNNING_LOW.serviceZ, terms = new Map(), supplierOf = new Map(), lastCost = new Map(), priced = new Map();
  for (const s of counts) { const k = s.item ?? s.code, t = terms.get(k) ?? terms.set(k, {}).get(k); t.casePack = s.casePack ?? t.casePack; t.minOrder = s.minOrder ?? t.minOrder; }
  // the newest bill says what it costs, whatever order the file is in
  for (const b of in_.bills ?? []) if (b.item) { if (b.unitCents != null && !(b.when < priced.get(b.item))) { priced.set(b.item, b.when); lastCost.set(b.item, centsEach(b)); } }
  const orders = (in_.pos ?? []).map((p) => ({ ...p, supplier: p.by }));
  const leads = leadTimes(orders, { asOf: end, now: today, sheet: counts.map((s) => ({ ...s, supplier: s.by })), told, billed: billDays(in_, orders) });
  // who supplies each: whoever it was last ordered from, by an order on file or by a bill less the days they take
  const placed = new Map(), switched = new Map(), named = new Map(), countedOn = new Map(), quote = new Map();
  const place = (item, day, by) => { if (item && by) (placed.get(item) ?? placed.set(item, []).get(item)).push({ day, by }); };
  for (const o of orders) if (!o.canceled && !o.rest && o.ordered <= today) place(o.item, o.ordered, o.by);
  for (const [item, xs] of in_.in) for (const a of xs) if (!a.order && !a.back && a.bill) place(item, isoOf(dayNo(a.day) - (leads.get(a.bill.by)?.days ?? 0)), a.bill.by);
  for (const c of counts) { const k = c.item ?? c.code; if (c.by) named.set(k, c.by), countedOn.set(k, c.counted); if (c.quotedLead != null) quote.set(k, { days: c.quotedLead, by: c.by }); }
  for (const k of new Set([...placed.keys(), ...named.keys()])) {
    const xs = (placed.get(k) ?? []).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)), last = xs.at(-1), sheetSays = named.get(k) ?? null, before = xs.at(-2);
    // the count names one supplier, and only one order went to another: that may be a one-off
    const once = last && sheetSays && last.by !== sheetSays && (!before || before.by === sheetSays);
    supplierOf.set(k, !last ? sheetSays : once ? sheetSays : last.by);
    if (once) switched.set(k, { to: sheetSays, other: last.by, day: last.day, sheet: true });
    // counted since it was last bought, and the count names someone it was never bought from: a new supplier, or an old list
    else if (last && sheetSays && last.by !== sheetSays && (countedOn.get(k) ?? "") > last.day && !xs.some((x) => x.by === sheetSays)) switched.set(k, { to: last.by, other: sheetSays, day: countedOn.get(k), sheet: true, never: true });
    else if (before && last.by !== before.by && xs.filter((x) => x.by === last.by).length === 1) switched.set(k, { to: last.by, other: before.by, day: last.day });
  }
  for (const [k, sup] of setBy ?? []) { supplierOf.set(k, in_.supplier(sup)); switched.delete(k); }
  /** How long a supplier takes for one item: as measured or quoted, else the days the count gives beside the item with no supplier named. */
  const leadFor = (sup, code) => {
    const t = sup ? leads.get(sup) ?? null : null;
    const q = quote.get(code);
    // the days beside the item itself, with no supplier named there, go before what the sheet says of the supplier elsewhere
    if (!sup || (t?.days != null && (t.measured || told?.has(sup) || !q || q.by || q.days === t.days))) return t;
    const days = q && (!q.by || q.by === sup) ? q.days : median([...quote].filter(([k, x]) => !x.by && supplierOf.get(k) === sup).map(([, x]) => x.days)) || null;
    return days == null ? t : { supplier: sup, measured: false, n: 0, sd: 0, reviewDays: 7, gaps: 0, open: [], lines: [], ...(t ?? {}), days, p90: days, quoted: days };
  };
  // what came in is read off the bills and off the orders marked in: with neither file there is only an old count to go by
  const hand = sheet?.length && (bills || pos?.length) ? onHandNow({ sheet: counts, rows: sales, asOf: end, now: today, came: in_.in }) : new Map();
  // what is on its way of each item. One from another supplier than the item's own counts too (the owner moved it, or the
  // count sheet names last year's), when it was made here or is recent and of the same name: an old one never closed would hide a shortage
  const coming = new Map(), same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
  for (const t of leads.values()) for (const o of t.open) if (o.item && dayNo(today) - dayNo(o.ordered) <= FORGOTTEN) (coming.get(o.item) ?? coming.set(o.item, []).get(o.item)).push({ ...o, qty: o.to_come === undefined ? o.qty : o.to_come });
  // and what the owner said is, where their orders are on no file
  for (const [who, c] of in_.coming ?? []) for (const l of c.lines) if (l.item) (coming.get(l.item) ?? coming.set(l.item, []).get(l.item)).push({ item: l.item, what: l.what, supplier: who, by: who, po: null, qty: l.qty, ordered: c.day });
  const tellsOf = new Map(); for (const c of (in_.coming ?? new Map()).values()) for (const l of c.lines) if (l.item) tellsOf.set(l.item, (tellsOf.get(l.item) ?? 0) + l.qty);
  const counted = (o, sup, what) => o.supplier === sup || o.made || (same(o.what, what) && dayNo(today) - dayNo(o.ordered) <= Math.max(30, 2 * (leads.get(o.supplier)?.days ?? 0)));
  const ahead = typeof lookDays === "function" ? lookDays : () => lookDays;
  const low = [], shelves = [...hand.values()].filter((h) => h.lines.length > 1).length >= SHELVES;
  // orders dated on days still to come teach nothing of how often a supplier is ordered from
  const astray = byKey((in_.ahead ?? []).filter((x) => x.file === "pos" && x.supplier).map((x) => ({ ...x, by: in_.supplier ? in_.supplier(x.supplier) : x.supplier, k: x.po ?? x.when })).filter((x, i, xs) => xs.findIndex((y) => y.by === x.by && y.k === x.k) === i), (x) => x.by);
  // what an item sold on one day, for what a doubt about that day's sales does to its swing
  const soldOn = new Map(), dayOf = (code, day) => { if (!soldOn.size) for (const r of sales) if (r.qty) { const k = `${r.code ?? r.what}\u0000${r.when}`; soldOn.set(k, (soldOn.get(k) ?? 0) + r.qty); } return soldOn.get(`${code}\u0000${day}`) ?? 0; };
  let wentBy = null;
  const wentOf = (code) => (wentBy ??= byKey(sales.filter((r) => r.qty), (r) => r.code ?? r.what)).get(code)?.map((r) => [r.when, r.qty]) ?? [];
  const drafts = new Map(), roughly = crudeOf({ rows: used.length ? [...rows, ...used] : rows, bills, sheet: in_.sheet ?? sheet, pos }, { asOf: end, today, coming: tellsOf }), before = pastOf({ rows, bills, sheet, pos }, { today });
  const read = products.map((p) => {
    const h = hand.get(p.code);
    const sup = supplierOf.get(p.code) ?? null;
    const lt = leadFor(sup, p.code);
    const out = { ...p, season: null, supplier: sup, onHand: h?.onHand ?? null, countDay: h?.countDay ?? null };
    if (!h || !lt || lt.days == null || p.unit !== "units") return out;
    const all = coming.get(p.code) ?? [], mine = all.filter((o) => counted(o, sup, p.what)), look = ahead(sup), L = lt.days, R = Math.max(lt.reviewDays, look), sdL = lt.sd;
    const open = mine.map((o) => { const usual = leads.get(o.supplier)?.days ?? L, over = dayNo(today) - dayNo(o.ordered) - usual; return { supplier: o.supplier, po: o.po ?? null, qty: o.qty ?? 0, day: o.ordered, made: Boolean(o.made), due: o.expected ?? isoOf(dayNo(o.ordered) + Math.ceil(usual)), late: o.expected ? o.expected < today : over > NEVER, ...(o.expected ? { told: true } : {}) }; });
    const onOrder = sum(open.map((o) => o.qty));
    // a count made since the files end has seen what they have not
    const old = Math.max(0, dayNo(today) - Math.max(dayNo(end), dayNo(h.countDay))), gap = Math.min(old, OLD_DAYS);
    const levels = (pace, spread) => { const safety = (T) => z * Math.sqrt(T * spread ** 2 + pace ** 2 * sdL ** 2); return { reorder: pace * (L + gap + look) + safety(L + gap + look), upTo: pace * (L + gap + R) + safety(L + gap + R) }; };
    p.season = p.ahead(L + gap + R);
    // on no bill or order at all: so of a whole count's worth of items and right nearly always, so it is said once above them
    out.unnamed = (in_.doubts.get(p.code) ?? []).some((d) => d.id === "unnamed");
    const { reorder, upTo } = levels(p.perDay, p.sdDay), position = h.onHand + onOrder;
    // nobody can say how many are in one of theirs, and with the fewest there can be it still isn't low: nothing to ask
    // an order that names no unit is for theirs where it is for about as many as they bill at once, and else may be for single
    // ones; and a month's one bill may be for goods that were on the shelf already
    const mostBilled = (item) => Math.max(0, ...(in_.in.get(item) ?? []).filter((a) => a.bill && !a.back && in_.unsized?.has(a.bill)).map((a) => a.qty));
    const fewest = Math.max(1, ...(in_.doubts.get(p.code) ?? []).map((d) => (d.id === "unit" ? d.least ?? 1 : 1))), boxed = fewest > 1 ? sum((in_.in.get(p.code) ?? []).filter((a) => a.day > h.countDay && a.day <= today && !a.back && in_.unsized?.has(a.bill ?? a.order)).map((a) => a.qty)) + sum(mine.filter((o) => o.unsized && (o.unit ? !/^(?:ea|each|pcs?|units?)$/i.test(o.unit) : o.qty <= 1.5 * mostBilled(p.code))).map((o) => o.qty ?? 0)) : 0;
    // sold by the case, and the count names no unit: in cases it is as it stands, in singles far fewer. Asked where that would change
    // the order by twice, unless counted in singles there would have been fewer than none on some evening before goods came
    const byBox = AMOUNTS.on ? in_.byBox?.get(p.code) ?? null : null, plain = byBox ? h.lines.filter((l) => !l.unit && !l.counted_in) : [], said_ = sum(plain.map((l) => l.onHand)), fewer = said_ - said_ / (byBox?.n ?? A_CASE), lots_ = (in_.in.get(p.code) ?? []).filter((a) => a.qty > 0 && !a.back);
    const either = said_ > 0 && p.perDay > 0 && position - fewer <= reorder && upTo - (position - fewer) >= TWICE * (position <= reorder ? upTo - position : 0) && leastBefore(h, { arrived: lots_, went: wentOf(p.code) }) - fewer >= -Math.max(7 * p.perDay, ...lots_.map((a) => a.qty / 2));
    const enough = boxed > 0 && !in_.lots?.has(sup) && position + (fewest - 1) * boxed > reorder;
    const cover = (n, pace) => (pace > 0 ? n / pace : Infinity), coverDays = cover(Math.max(0, h.onHand), p.perDay), dayIn = (d) => (Number.isFinite(d) ? isoOf(d) : null);
    const runsOut = dayIn(Math.max(dayNo(end), dayNo(h.countDay)) + Math.floor(coverDays));
    // bought by the box, it is ordered in whole ones
    const box = in_.per?.get(p.code) ?? null, own = terms.get(p.code) ?? {}, t = box && !(own.casePack > 0 && own.casePack % box.n === 0) ? { ...own, casePack: box.n } : own, orderFor = (have, level = upTo) => { const need = Math.max(0, level - have); return { need: Math.ceil(need - 1e-9), qty: Math.max(roundUp(need - 1e-9, t.casePack), t.minOrder ?? 0) }; };
    // what would be ordered with so many fewer there, or at another pace: 0 where it would not be low
    const spreadAt = (pace) => (p.perDay > 0 ? (p.sdDay * pace) / p.perDay : p.sdDay || pace * 2), would = (less, pace, near = 1, spread = spreadAt(pace), paces = null) => { const at = paces ? { reorder: levels(paces(L + gap + look), spread).reorder, upTo: levels(paces(L + gap + R), spread).upTo } : levels(pace, spread); return pace > 0 && position - less <= near * at.reorder ? orderFor(position - less, at.upTo).qty : 0; };
    // the day it is out, with what is on its way arriving when it usually would. What is due by now and is not here comes tomorrow at the soonest
    const dryDay = (have, coming) => {
      let left = have - p.perDay * old, from = dayNo(today);
      if (left < Math.min(1, p.perDay)) return from;
      for (const o of coming.filter((x) => !x.late && x.qty > 0).map((x) => ({ qty: x.qty, on: Math.max(dayNo(x.due), dayNo(today) + 1) })).sort((a, b) => a.on - b.on)) { const wait = o.on - from; if (cover(left, p.perDay) < wait) break; left += o.qty - p.perDay * wait; from += wait; }
      return from + Math.floor(cover(left, p.perDay) + 1e-9);
    };
    const arrived = in_.in.get(p.code) ?? [], lost = sum(open.filter((o) => o.late).map((o) => o.qty)), doubts = [...(in_.doubts.get(p.code) ?? []).filter((d) => !d.sure && d.id !== "unnamed").map((d) => ({ pace: null, must: false, blank: false, ...d })), ...doubtsOf(p, h, arrived, mine, all.filter((o) => !mine.includes(o)), { now: today, end, leads, wait: L, shelves, astray: (astray.get(sup) ?? []).map((o) => ({ ...o, few: (lt.gaps ?? 0) + 1 < FEW_ORDERS })) })];
    const seen = countFits(h.onHand, { arrived, went: wentOf(p.code), today, pace: p.perDay }), fits = seen?.short && in_.lots?.has(sup) ? null : seen;
    if (fits) doubts.push({ id: "shelf", sold: 0, pace: null, must: false, blank: false, quiet: false, ...(fits.short ? { less: -fits.short, says: `By what sold and what came, ${n0(fits.short)} more than you counted were there before ${short(fits.day)}.`, look: "Look if the count is in boxes, or if a bill is missing." } : { less: h.onHand, says: `By your count you never had fewer than ${n0(fits.over)}, and you still bought about ${n0(fits.lot)} at a time.`, look: "Look if it was counted in smaller ones than you sell." }) });
    // a small order placed while there was enough to last until the next one came is a top-up, and no order in boxes
    const topped = doubts.findIndex((d) => d.placed && position - d.placed.qty + p.perDay * (dayNo(today) - dayNo(d.placed.day)) >= p.perDay * (L + gap + R));
    if (topped >= 0) doubts.splice(topped, 1);
    // billed well before they usually bring it: counted as here, and the shelf may wait for it
    const early = arrived.flatMap((a) => { const usual = a.order && !a.marked && a.day > h.countDay ? leads.get(a.order.supplier) : null, due = usual?.days != null ? dayNo(a.order.ordered) + Math.ceil(usual.days) : null; return due > dayNo(today) && due > dayNo(a.day) + Math.max(2, z95 * (usual.sd || 0)) ? [{ qty: a.qty, due: isoOf(due), po: a.order.po ?? null, day: a.day }] : []; });
    const dry = dryDay(h.onHand, open), waits = early.length ? dryDay(h.onHand - sum(early.map((a) => a.qty)), [...open, ...early]) : dry;
    Object.assign(out, { onOrder, leadDays: L, measured: lt.measured, reviewDays: R, spanDays: L + gap + R, gaps: lt.gaps ?? 0, reorder, upTo, coverDays: p.perDay > 0 ? coverDays : null, daysLeft: Math.max(0, coverDays - old), runsOut, open, dry: dayIn(Math.min(dry, waits)), unless: waits < dry ? early[0] : null, low: p.perDay > 0 && (position <= reorder && !enough || either), orderQty: dayNo(today) - dayNo(end) > OLD_DAYS ? null : 0, about: null,
      again: lost > 0 && dayNo(today) - dayNo(end) <= OLD_DAYS ? orderFor(position - lost).qty : null, check: null });
    const qty = out.low ? orderFor(position).qty : 0;
    // bought by the box, and the count names no unit: in singles, or in boxes. Asked once for the sheet, where counted in boxes
    // it would be a shelf like any other and less would be ordered. How many it is said to be decides, never what it is worth
    if (either) { const name = unitSaid(byBox.word) ?? "case"; doubts.push({ id: "shelf_unit", says: `You sell it by the ${name}, and your count says ${n0(said_)}. That may be ${boxesOf(said_, name)}, or ${n0(said_)} singles${byBox.n ? `, which is ${n0(Math.round((said_ / byBox.n) * 10) / 10)} of ${n0(byBox.n)}` : ""}.`, look: "Say if the count is in singles or in cases.", less: fewer, sold: 0, pace: null, must: false, blank: true, quiet: false, first: true, count: { qty: said_, n: byBox.n, word: name, sold: true } }); }
    const loose = !byBox && box && h.lines.some((l) => !l.unit && !l.counted_in) ? sum(h.lines.filter((l) => !l.unit && !l.counted_in).map((l) => l.onHand)) : 0;
    if (AMOUNTS.on && out.low && loose > 0) {
      const more = (box.n - 1) * loose, least = leastBefore(h, { arrived, went: wentOf(p.code) }) + more, other = position + more <= reorder ? orderFor(position + more).qty : 0, name = unitSaid(box.word) ?? "box";
      if (least <= A_SHELF * p.perDay && orderFor(position).qty > other) doubts.push({ id: "shelf_unit", says: `Your count says ${n0(loose)}. That may be ${n0(loose)}, or ${boxesOf(loose, name)} of ${n0(box.n)}, which is ${n0(loose * box.n)}.`, look: "Say if the count is in singles or in cases.", less: -more, sold: 0, pace: null, must: false, blank: true, quiet: false, first: true, count: { qty: loose, n: box.n, word: name } });
    }
    // no order of theirs is on any file, and nobody has said: how many are on their way is not known, and is not none.
    // The number waits for it (lib/order_amounts.js), as it does for how many are in a box
    if (in_.wayOpen?.has(sup)) {
      out.unsaid = { was: in_.wayOpen.get(sup) };
      if (AMOUNTS.on && out.low) doubts.push({ id: "way", says: in_.partly?.has(sup) ? "Some of their bills are for no order on your files, so more may be on its way." : "No file says what is already on its way from them.", look: "Say what is, or that nothing is.", less: -Infinity, sold: 0, pace: null, must: false, blank: true, quiet: false, first: true });
    }
    if (box) out.box = { n: box.n, word: unitSaid(box.word) ?? "box" };
    // their smallest order may be in boxes too, unless fewer than that many were ever bought at once
    if (box && own.minOrder > 0 && own.minOrder * box.n > qty && qty > 0 && !arrived.some((a) => a.bill && !a.back && !a.part && !a.parts && a.qty < own.minOrder * box.n)) doubts.push({ id: "minimum", says: `Their smallest order is ${n0(own.minOrder)}, taken as ${n0(own.minOrder)} of yours. In boxes that is ${n0(own.minOrder * box.n)}.`, look: "Look which it is.", less: 0, sold: 0, pace: null, to: Math.max(qty, own.minOrder * box.n), must: false, blank: false, quiet: false });
    // what is low if it takes another so many days
    const lowAt = (days) => p.perDay * (days + gap + look) + z * Math.sqrt((days + gap + look) * p.sdDay ** 2 + p.perDay ** 2 * sdL ** 2);
    const turned = switched.get(p.code), theirs = turned ? leads.get(turned.other) : null;
    if (turned) doubts.push({ id: "who", says: turned.never ? `Your count of ${short(turned.day)} names ${turned.other}, and all you bought of it came from ${turned.to}. This one goes to ${turned.to}.` : turned.sheet ? `Your count names ${turned.to}, and your newest order for it, of ${short(turned.day)}, went to ${turned.other}. This one goes to ${turned.to}.` : `Your newest order for it, of ${short(turned.day)}, went to ${turned.to}, and the ones before to ${turned.other}. This one goes to ${turned.to}.`, look: "Change who supplies it if that is wrong.", less: theirs?.days == null ? (out.low ? 0 : NaN) : out.low ? p.perDay * (theirs.days + Math.max(theirs.reviewDays, look) - L - R) : lowAt(theirs.days) - reorder, sold: 0, pace: null, must: Boolean(turned.sheet) && theirs?.days == null, blank: false, quiet: false });
    // each by what it would change alone, and all of them together, since two small ones can hide what one alone would not
    
    // one sold only once, or not at all with a credit taken off, is paced from that day as a new one is
    const over = p.times <= 1 && p.newDays ? p.newDays : p.paceDays, paceOf = (d) => d.pace ?? Math.max(0, (p.perDay * p.paceDays) / over + d.sold / over);
    // a sale more or fewer on one day moves the swing of its days by more than the pace: a big one taken off leaves them steadier
    const spreadOf = (d) => { if (d.pace != null || !d.sold || !d.day || over < 2) return undefined; const was = dayOf(p.code, d.day), to = paceOf(d); return Math.sqrt(Math.max(0, p.sdDay ** 2 * (p.paceDays - 1) + p.paceDays * p.perDay ** 2 - was ** 2 + Math.max(0, was + d.sold) ** 2 - over * to ** 2) / (over - 1)); };
    const moved = (d, near) => (d.must || d.blank || !Number.isFinite(d.less) ? Infinity : d.to != null ? Math.abs(d.to - qty) : Math.abs(would(d.less, paceOf(d), near, spreadOf(d), d.paces) - qty));
    // goods billed since the count that may have been on the shelf when it was made: said once above of all of a supplier's,
    // and on the line too where the order would be several times as many, or some where none is. How many is not said: it was
    // right in 5 of 137, and a wrong figure beside a right one invites a wrong order. No more of them than is left now can have
    // been there: the rest would have sold what nobody had
    for (const d of doubts) if (d.twice) {
      const all = d.less, had = d.less = Math.max(0, Math.min(all, Math.floor(h.onHand))), then = had > 0 ? would(had, paceOf(d)) : 0;
      if (then > 0 && then >= TWICE * qty) Object.assign(d, { near: true, says: `${had < all ? "Some of the" : "The"} ${d.twice} may have been on the shelf already when you counted.` });
    }
    const both = (side, some = doubts.filter((d) => !d.quiet)) => { const ds = some.filter((d) => Number.isFinite(d.less)), add = sum(ds.map((d) => (side * d.less > 0 ? d.less : 0))), sells = (p.perDay * p.paceDays + sum(ds.map((d) => (side * d.sold > 0 ? d.sold : 0)))) / over, paces = ds.flatMap((d) => (d.pace == null ? [] : [d.pace])); return would(add, Math.max(0, side > 0 ? Math.max(sells, ...paces) : Math.min(sells, ...paces)), out.low ? 1 : NEARLY); };
    // last year's pace for the weeks ahead, where it would change what is ordered now
    if (p.season) { const alone = would(0, p.season.times == null ? p.season.perDay : p.perDay * p.season.times, 1, undefined, p.season.times == null ? p.season.paces : (d) => p.perDay * p.season.paces(d)); out.season = { ...p.season, matters: out.low ? Math.abs(alone - qty) >= Math.max(1, MUCH * qty) : alone > 0 }; }
    // several times what sells now, in the days this order lasts or the weeks after it, by last year: not in the number, and named
    // on the card. Not where what is there and ordered would last through it
    const until = Math.ceil(gap + L + R), later = until + SEASON.weeks * 7, sold = (a, b) => p.ahead.lastYear(a, b), beats = (a, b) => p.perDay > 0 && sold(a, b) >= COMING * p.perDay * (b - a);
    out.coming = (beats(0, until) || beats(until, later)) && sold(0, later) > position + qty ? { soon: beats(0, until), times: Math.max(sold(0, until) / until, sold(until, later) / (later - until)) / p.perDay } : null;
    // the one that could change it most, and of two alike that it may not be sold any more
    const near = out.low ? 1 : NEARLY, gone = (d) => Number(d.id === "stopped" || d.id === "quiet"), most = (xs) => xs.reduce((m, d) => { const by = m ? moved(d, near) - moved(m, near) || gone(d) - gone(m) : 1; return by > 0 ? d : m; }, null);
    // what was put right for sure is no doubt, and is told; a line dated wrong is worth a word only where it would change what is ordered
    out.fixed = out.low ? (in_.doubts.get(p.code) ?? []).filter((d) => d.sure).map((d) => d.says) : [];
    out.misdated = doubts.some((d) => d.id === "ahead" && (Number.isNaN(d.less) || moved(d, out.low ? 1 : NEARLY) > 0));
    // a second sum that shares nothing with this one: where the two are far apart, neither is sure
    const rough = roughly({ code: p.code, what: p.what, supplier: sup, leadDays: L, boxOf: box?.n ?? null }), there = Math.max(0, h.onHand) + onOrder, far = apart(rough, { qty, have: there, pace: p.perDay });
    out.agrees = Boolean(rough) && !far;
    const doubted = far && { id: "crude", ...farSaid(far, { have: there, pace: p.perDay }), less: 0, sold: 0, pace: null, must: true, blank: false, quiet: false };
    if (!out.low) {
      // what would have it ordered: more sold, or fewer there
      // a quiet one is said here only where it would leave the shelf empty before an order could come
      // bills that may come late and wouldn't have it ordered if they did are asked about once above, as on what is ordered
      const every = doubts.filter((d) => !d.quiet || (d.less > 0 && h.onHand - d.less < p.perDay * L) || (d.id === "pace" && would(0, d.pace) > 0)), heard = every.filter((d) => !d.twice || d.near), up = heard.filter((d) => !(d.id === "pace" && p.trend === "slower") && (d.less > 0 || d.sold > 0 || d.pace > p.perDay || Number.isNaN(d.less)));
      if (heard.length < every.length && both(1, every) > 0) out.lag = every.find((d) => d.twice && !d.near).supplier ?? null;
      if (up.length && (both(1, heard) > 0 || up.some((d) => Number.isNaN(d.less)))) out.check = most(up), out.moves = moved(out.check, near);
      else if (doubted) out.check = doubted, out.moves = upTo;
      return out;
    }
    // what the number needs is not in the files: it is low, and how many to order is for whoever fills that in
    const missing = FIRST.map((id) => doubts.find((d) => d.id === id && d.first)).find(Boolean) ?? doubts.find((d) => d.first) ?? doubts.find((d) => d.blank || !Number.isFinite(d.less));
    const { need } = orderFor(position), least = Math.max(1, t.casePack ?? 0, MUCH * qty), rougher = (to) => to >= FAR.wide * qty || FAR.wide * to <= qty, far_ = (d) => { const to = would(d.less, paceOf(d), 1, spreadOf(d), d.paces); return to >= TWICE * qty || TWICE * to <= qty; }, soft = (d) => d.aside || (LARGELY.has(d.id) && !(d.quiet && d.id !== "pace") ? (!d.must || d.id === "who") && !d.blank && Number.isFinite(d.less) && !far_(d) : d.quiet || (QUIETLY.has(d.id) && !d.blank && Number.isFinite(d.less))), unsure = doubts.filter((d) => !soft(d)), apart_ = (xs) => xs.some((d) => moved(d, 1) >= least) || xs.length > 1 && [1, -1].some((side) => Math.abs(both(side, xs) - qty) >= least);
    if (missing) out.check = { ...missing, blank: true }, out.again = null;
    else if (apart_(unsure)) out.check = most(unsure), out.moves = moved(out.check, 1);
    // a rough sum is for a mistake in the reading, which is several times out, and not for a small difference
    else if (doubted && rougher(would(position - far.there, far.aDay))) out.check = doubted, out.moves = qty;
    // known of, and seldom put right by looking: said quietly, by the same rule
    const here = doubts.filter((d) => d.id !== "bill_days" || d.near);
    if (!out.check && apart_(here)) out.about = most(here);
    // and the rough sum, where it is nearer than that
    if (!missing && !out.check && !out.about && doubted) out.about = doubted;
    // something is open that would change it by less than that: the line stays quiet, and the card doesn't say nothing is
    out.slight = !out.check && !out.about && here.some((d) => moved(d, 1) > 0);
    // the last guard, after everything above and going by none of it: far more than was ever bought at once is never sure
    const each = lastCost.get(p.code), over_ = missing ? null : muchMore(before({ code: p.code, what: p.what, supplier: sup }), { qty: box ? qty / box.n : qty, cents: each > 0 ? each * qty : null });
    if (over_) {
      out.over = overSaid(over_, box);
      if (!out.check) Object.assign(out, { check: { id: "over", ...out.over, less: 0, sold: 0, pace: null, must: true, blank: false, quiet: false }, about: null, moves: qty });
    }
    // the same of every item of theirs, so whoever lists several says it once
    out.lag = doubts.find((d) => d.id === "bill_days" && moved(d, 1) > 0)?.supplier ?? null;
    Object.assign(out, missing ? { orderQty: null } : { orderQty: qty, need, minOrder: t.minOrder ?? null, casePack: t.casePack ?? null });
    const arrives = isoOf(dayNo(today) + Math.ceil(L));
    const tight = coverDays < L;
    low.push({ kind: "running_low", ...(missing?.first && missing.id !== "way" ? { unknown: true } : {}), who: p.what, code: p.code, supplier: sup, onHand: h.onHand, onOrder, ...(out.unsaid ? { unsaid: true } : {}), coverDays, runsOut, arrives, leadDays: L, measured: lt.measured, short: tight,
      evidence: { file: sheetFile, lines: [h.countLine], also: [{ file, lines: p.lines.slice(-12) }, { file: posFile, lines: lt.lines.slice(-6) }] },
      move: missing ? missing.plainLook ?? missing.look : `Order ${qty} of ${p.what} from ${sup} today.`, rule: "RUNNING_LOW", says: RULES.RUNNING_LOW.says, shadow: true,
      // read by people who may not see costs too
      detail: missing ? `${missing.plain ?? missing.says} ${missing.plainLook ?? missing.look}` : tight
        ? `${p.what} runs out around ${said(runsOut)} at this pace. An order today arrives around ${said(arrives)}.`
        : `${p.what} is down to about ${Math.round(coverDays)} days. Order now and it arrives around ${said(arrives)}, before it runs out.` });
    if (missing) return out;
    const d = drafts.get(sup) ?? { supplier: sup, leadDays: L, measured: lt.measured, arrives, lines: [] };
    d.lines.push({ code: p.code, what: p.what, qty, need, casePack: t.casePack ?? null, minOrder: t.minOrder ?? null,
      forced: qty - need, unitCents: lastCost.get(p.code) ?? null, ...(out.check ? { check: `${out.check.plain ?? out.check.says} ${out.check.plainLook ?? out.check.look}${out.over && out.check.id !== "over" ? ` ${out.over.plain}` : ""}` } : out.about ? { about: `${out.about.plain ?? out.about.says} ${out.about.plainLook ?? out.about.look}` } : {}), ...(out.box ? { box: out.box } : {}) });
    drafts.set(sup, d);
    return out;
  });
  if (!AMOUNTS.on) bare(read, low, drafts);
  for (const d of drafts.values()) d.cents = sum(d.lines.map((l) => Math.round((l.unitCents ?? 0) * l.qty)));
  low.sort((a, b) => a.coverDays - b.coverDays);
  return { asOf: end, now: today, rows: sales, products: read, low, drafts: [...drafts.values()], suppliers: [...leads.values()], needs, came: in_ };
}

/** With no amounts given (lib/order_amounts.js): what is low stays, and how many to order, with what is said of that number, goes. What can't be told of an item is still said. */
function bare(read, low, drafts) {
  const blank = new Set();
  for (const p of read) {
    if (p.check?.blank) blank.add(p.code);
    Object.assign(p, { orderQty: null, ...("again" in p ? { again: null } : {}), ...("need" in p ? { need: null } : {}), lag: null });
    if (p.low) { if (!p.check?.blank) p.check = null; Object.assign(p, { about: null, over: null, slight: false, fixed: [] }); }
  }
  for (const l of low) if (!blank.has(l.code)) l.move = `Order ${l.who} from ${l.supplier} today.`;
  drafts.clear();
}

/**
 * The stock reading of a business's own inputs: its files, what its products are made of (setup.entered.material), the
 * days it typed for a supplier and the supplier it set for an item (setup.edits), so every screen that says what is low
 * reads the same. more.now: the real day, where the inputs don't carry it.
 */
export function stockOf(inputs, more = {}) {
  const { rows = [], bills = null, sheet = null, pos = null, setup = null, files = {} } = inputs ?? {}, word = (x) => String(x ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  const recipes = Array.isArray(setup?.entered?.material) ? setup.entered.material : [], now = more.now ?? inputs?.came?.now ?? nowOf(inputs, more.asOf ?? null), came = cameOf(inputs, more.asOf ?? null, now);
  let used = [];
  if (recipes.length) {
    // a material is typed by its name or its code; the bills and the count say which code it is
    const code = new Map(), what = new Map();
    for (const x of [...(came.bills ?? []), ...(came.sheet ?? [])]) { const id = x.item ?? x.code; if (id) { code.set(word(x.what), id); code.set(word(x.code), id); } }
    for (const x of [...(came.sheet ?? []), ...(came.bills ?? [])]) { const id = x.item ?? x.code; if (id && x.what) what.set(id, x.what); }
    used = usedRows(came.rows, recipes, (n) => code.get(word(n)) ?? n).map((r) => ({ ...r, what: what.get(r.code) ?? r.what }));
  }
  const edits = (Array.isArray(setup?.edits) ? setup.edits : []).filter((e) => e && typeof e === "object"), told = new Map(), setBy = new Map(), days = new Map();
  for (const e of edits) if (e.kind === "supplier" && e.property === "lead_days" && Number(e.value) > 0) days.set(word(e.key), Number(e.value));
  if (days.size) for (const x of [...(bills ?? []), ...(sheet ?? []), ...(pos ?? [])]) if (x.supplier && days.has(word(x.supplier))) told.set(came.supplier(x.supplier), days.get(word(x.supplier)));
  const moved = edits.filter((e) => e.kind === "item" && e.property === "supplier" && e.value);
  if (moved.length) { const by = new Map(); for (const r of [...came.rows, ...used]) { by.set(word(r.what), r.code ?? r.what); if (r.code) by.set(word(r.code), r.code); } for (const e of moved) if (by.has(word(e.key))) setBy.set(by.get(word(e.key)), String(e.value)); }
  return stock({ rows, bills, sheet, pos, told, setBy, came, used, ...(files.sheet ? { sheetFile: files.sheet } : {}), ...more, now });
}

/** A draft purchase order as plain text the owner can paste into an email or read down the phone. */
export function draftText(d, { business = "We" } = {}) {
  const lines = d.lines.map((l) => `- ${l.qty} × ${l.what}${l.code ? ` (${l.code})` : ""}${l.box ? `, which is ${boxesSaid(l.qty, l.box)}` : ""}`);
  return [`Purchase order for ${d.supplier}`, "", `${business} would like to order:`, ...lines, "", "Please confirm the delivery day. Thank you."].join("\n");
}
