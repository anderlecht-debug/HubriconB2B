/**
 * Whether a table is one Hubris has an importer for (lib/owner_route.js readAnyFile), told from its headings and its name before any importer sees it.
 * An importer reads whatever has a customer, a day and an amount, and a board of open jobs has all three: taken for sales it would put money on the map
 * that nobody was paid. So a table is only given to one where something says that is what it is, and where nothing says it is something else.
 *
 *   knownGuess(table)   { kind, sure } or null. sure: false where it could be sales and nothing says so
 * Pure.
 */
import { fold } from "./ontology.js";

const RX = {
  customer: /\b(?:customer|client|sold to|bill to|account)\b/, supplier: /\b(?:supplier|vendor|payee|bought from)\b/, date: /\bdate\b|^(?:day|when|invoiced|posted)$/, item: /\b(?:item|product|sku|part|description|material|service|style|what)\b/,
  amount: /\b(?:amount|total|ext(?:ended)?(?: price)?|sales|revenue|net|line total|subtotal|cost|value)\b/, qty: /\b(?:qty|quantity|units|count|pcs|pieces|cases|ordered)\b/, invoice: /\b(?:invoice|inv|bill|transaction)\b(?!.*\b(?:total|amount)\b)|^num$|^no\.?$/,
  owed: /\b(?:balance|open amount|amount due|due date|paid|owed|current|past due|over 90|days late)\b/, bank: /\b(?:debit|credit|withdrawals?|deposits?|balance|money in|money out)\b/, count: /\b(?:on hand|counted|count|qty|quantity|in stock)\b/,
};
/** A heading no invoice line has: what is to be done, who does it, where it stands. */
const OTHER = /\b(?:promis\w*|status|stage|quoted?|job|work order|machine|operator|hours|hrs|sample|reason|rma|need(?:ed)?(?: by)?|expected|estimate|valid|follow ?up|won|pick ?up|rent\w*|route|driver|done|press|mold|die|return\w*|deposit|out on|back on|defect|start|finish|warranty|claim|probability|next step)\b/;
const SAYS = {
  invoices: /\b(?:sales|inv|invoices?|invoiced|sold|revenue)\b/, bills: /\b(?:bills?|purchases?(?! orders?)|expenses?|payables?|vendor invoices|supplier invoices|a\/?p|bought)\b/, receivables: /\b(?:ag(?:e)?ing|aged|receivables?|a\/?r|owed|owing|owes?|open invoices|unpaid|collections)\b/,
  purchase_orders: /\b(?:pos?|purchase orders?|p\.o\.?s?|on order)\b/, stock_count: /\b(?:inventory|stock|on hand|count|cycle count)\b/, statement: /\b(?:bank|statement|checking|credit card|transactions|activity|account \d+)\b/,
};
const NOT = /\b(?:quotes?|quoted|estimates?|jobs?|backlog|board|samples?|returns?|routes?|rentals?|deposits?|commissions?|warranty|claims?|leads?|pipeline|complaints?|consign\w*|budget|forecast|targets?|goals?|log)\b/;

export function knownGuess(t) {
  const table = t.table; if (table.way) return null;
  const heads = table.heads.map((h) => fold(String(h ?? "")).replace(/_+/g, " ").replace(/[.#:]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean), has = (k) => heads.some((h) => RX[k].test(h)), other = heads.some((h) => OTHER.test(h));
  const above = table.above.flatMap((r) => r.cells).filter(Boolean).join(" . "), said = fold(`${t.file} . ${t.tab ?? ""} . ${above}`.replace(/([a-z])([A-Z])/g, "$1 $2")).replace(/[_-]/g, " "), says = (k) => SAYS[k].test(said), never = NOT.test(said);
  const po = heads.some((h) => /^(?:po|purchase order|p o)\b/.test(h));
  if (has("supplier") && !has("customer")) {
    if (says("purchase_orders") && !says("bills") && has("item") && has("qty") && (po || has("date") || heads.some((h) => /\border(?:ed)?\b/.test(h)))) return { kind: "purchase_orders", sure: true };
    if (has("date") && has("amount") && !never && !po && (says("bills") || heads.some((h) => /\b(?:bill|invoice|inv)\b/.test(h)))) return { kind: "bills", sure: true };
    return null;
  }
  if (says("statement") && has("date") && (has("bank") || has("amount")) && !has("customer") && !has("qty") && !never) return { kind: "statement", sure: true };
  if (says("receivables") && has("customer") && has("date") && has("invoice") && !has("item") && has("owed")) return { kind: "receivables", sure: true };
  // named for it, whatever is missing: its importer says what, and the owner reads that
  if (says("receivables") && has("customer") && heads.some((h) => /^(?:current|1 ?- ?30|total)$/.test(h))) return { kind: "receivables", sure: true };
  if (says("stock_count") && has("item") && has("count") && /\bcount(?:ed)?\b/.test(said) && !has("customer") && !has("amount") && !other) return { kind: "stock_count", sure: true };
  if (/\bsales by (?:customer|product|item)\b/.test(said) && has("date") && has("amount") && has("item")) return { kind: "invoices", sure: true };
  const invoice = heads.some((h) => /\b(?:invoice|inv)\b/.test(h)), money = has("amount") || (has("qty") && heads.some((h) => /\b(?:price|rate|each)\b/.test(h)));
  if (!has("customer") || !money || !has("date")) return null;
  if ((never || other) && !(says("invoices") && invoice)) return null;
  if (invoice || says("invoices")) return { kind: "invoices", sure: true };
  return has("qty") && has("item") ? { kind: "invoices", sure: false } : null;
}

// ── the same table under the names its importer knows ──
/** What each column of a kind is called, in the order they are looked for: [name, what its heading says, what stands under it, what its heading never says]. */
const COLS = {
  invoices: [["Invoice Date", /\b(?:invoice|inv|posted|sold|sale|date|day|shipped|billed)\b/, "day", /\b(?:due|paid|promis\w*|expected|need\w*|received)\b/], ["Customer", RX.customer, "words", /\b(?:number|no|id|code|phone|po)\b/], ["Item", RX.item, "words", /\b(?:number|no|code|type|class)\b/], ["Qty", /\b(?:qty|quantity|units?|pcs|pieces|cases|shipped|sold)\b/, "number", /\b(?:price|cost|total|amount)\b/], ["Line Total", /\b(?:ext(?:ended)?|line total|amount|amt|total|net|sales|revenue)\b/, "number", /\b(?:unit|each|qty|tax|freight|cost)\b/], ["Unit Price", /\b(?:price|rate|each)\b/, "number", /\b(?:ext(?:ended)?|total)\b/], ["Invoice Number", /\b(?:invoice|inv|doc ?no|document|transaction|num|number|ref|no)\b/, "code", /\b(?:customer|date|po|item)\b/]],
  bills: [["Bill Date", /\b(?:bill|invoice|inv|date|day|received)\b/, "day", /\b(?:due|paid)\b/], ["Vendor", RX.supplier, "words", /\b(?:number|no|id|code)\b/], ["Item", RX.item, "words", /\b(?:number|no|code|type)\b/], ["Qty", /\b(?:qty|quantity|units?|pcs|pieces)\b/, "number", /\b(?:price|cost|total)\b/], ["Amount", /\b(?:ext(?:ended)?|amount|amt|total|net)\b/, "number", /\b(?:unit|each|tax|freight)\b/], ["Unit Cost", /\b(?:cost|price|rate|each)\b/, "number", /\b(?:ext(?:ended)?|total)\b/], ["Bill Number", /\b(?:invoice|inv|bill|num|number|ref|no)\b/, "code", /\b(?:vendor|supplier|date|po|item)\b/]],
  purchase_orders: [["Order Date", /\b(?:order(?:ed)?|placed|po|date)\b/, "day", /\b(?:due|expected|eta|arriv\w*|promis\w*|need\w*|received)\b/], ["Received Date", /\b(?:received|arrived|came in)\b/, "day", null], ["Supplier", RX.supplier, "words", /\b(?:number|no|id|code)\b/], ["Item", RX.item, "words", /\b(?:number|no|code|type)\b/], ["Qty Received", /\b(?:rec(?:ei)?v?e?d|rec d|rcvd|arrived|came in|got|in so far)\b/, "number", null], ["Qty Ordered", /\b(?:order(?:ed)?|qty|quantity|units?)\b/, "number", /\b(?:cost|price|amount|total|open|left)\b/], ["Unit Cost", /\b(?:cost|price|each)\b/, "number", /\b(?:ext(?:ended)?|total)\b/], ["PO Number", /\b(?:po|order|number|no|ref)\b/, "code", /\b(?:item|part|supplier|vendor|date)\b/]],
  statement: [["Date", /\b(?:date|posted|day|posting)\b/, "day", null], ["Description", /\b(?:description|details?|memo|payee|transaction|narrative|what)\b/, "words", null], ["Balance", /\bbalance\b/, "number", null], ["Debit", /\b(?:debits?|withdrawals?|money out|out|paid out)\b/, "number", null], ["Credit", /\b(?:credits?|deposits?|money in|in|paid in)\b/, "number", null], ["Amount", /\bamount\b/, "number", null]],
  stock_count: [["Count Date", /\b(?:date|day|counted|as of)\b/, "day", null], ["Description", RX.item, "words", /\b(?:number|no|code|type)\b/], ["Item Code", /\b(?:item|part|sku|code|product)\b/, "code", null], ["On Hand", RX.count, "number", null]],
};
const LEAST = { invoices: ["Invoice Date", "Customer", "Item", "Line Total"], bills: ["Bill Date", "Vendor", "Amount"], purchase_orders: ["Order Date", "Supplier", "Qty Ordered"], statement: ["Date"], stock_count: ["Count Date", "On Hand"] };
const ISNT = /^(?:-+|–|—|n\/?a|tb[ad]|\?+)$/i, NUMBER = /^\(?-?\p{Sc}?\s*-?[\d,]*\.?\d+\)?(?:\s*(?:ea|pcs?|units?|cs|lbs?))?$/iu;
/**
 * The table with each column under the one name its importer has for it, days written one way and nothing where nothing was: { rows, as: [[theirs, ours]], none: nothing has come in yet, on: the day the title gives },
 * or null where a column it can't do without isn't there, or two could be it.
 */
export function named(t, kind, { dayOf, nothingCame = false, said = null }) {
  const { heads, body, place } = t.table, want = COLS[kind]; if (!want) return null;
  const cols = heads.map((h, i) => { const vs = body.map((r) => String(r.cells[i] ?? "").trim()).filter((v) => v && !ISNT.test(v)), share = (f) => vs.length > 0 && vs.filter(f).length >= vs.length * 0.9; return { i, h: fold(h).replace(/[._#:'’]+/g, " ").replace(/\s+/g, " ").trim(), raw: h, day: share((v) => dayOf(v)), number: share((v) => NUMBER.test(v)), some: vs.length > 0 }; }).filter((c) => c.h && c.some);
  const out = new Map(), used = new Set();
  for (const [name, is, sort, not] of want) {
    const fits = cols.filter((c) => !used.has(c.i) && is.test(c.h) && !not?.test(c.h) && (sort === "day" ? c.day : sort === "number" ? c.number && !c.day : sort === "words" ? !c.number && !c.day : !c.day)); if (!fits.length) continue;
    // two that could be it: the one whose heading says it outright, and else nobody can tell
    const sure = fits.filter((c) => c.h === name.toLowerCase()), one = fits.length === 1 ? fits[0] : sure.length === 1 ? sure[0] : sort === "code" || !LEAST[kind].includes(name) ? fits[0] : null; if (!one) return null;
    out.set(name, one); used.add(one.i);
  }
  // each customer's name on a line alone over what they bought, as the books print it
  if (kind === "invoices" && !out.has("Customer") && place?.over != null) out.set("Customer", { i: place.over, raw: null });
  // counted on the day the sheet's own title says
  const on = kind === "stock_count" && !out.has("Count Date") && said ? said : null;
  if (LEAST[kind].some((k) => !out.has(k) && !(on && k === "Count Date")) || (kind === "statement" && !out.has("Amount") && !(out.has("Debit") && out.has("Credit")))) return null;
  const names = [...out.keys()], none = kind === "purchase_orders" && nothingCame && !out.has("Qty Received") && !out.has("Received Date");
  return { rows: [[...names, ...(none ? ["Qty Received"] : []), ...(on ? ["Count Date"] : [])], ...body.map((r) => [...names.map((k) => { const v = String(r.cells[out.get(k).i] ?? "").replace(/\s+/g, " ").trim(); return ISNT.test(v) ? "" : /Date/.test(k) ? dayOf(v) ?? v : v; }), ...(none ? ["0"] : []), ...(on ? [on] : [])])], as: [...out].filter(([k, c]) => c.raw && fold(c.raw) !== fold(k) && (LEAST[kind].includes(k))).map(([k, c]) => [c.raw, k]), none, on };
}
