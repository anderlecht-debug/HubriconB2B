/**
 * Whether a table is one Hubris has an importer for (lib/owner_route.js readAnyFile), told from its headings and its name before any importer sees it.
 * An importer reads whatever has a customer, a day and an amount, and a board of open jobs has all three: taken for sales it would put money on the map
 * that nobody was paid. So a table is only given to one where something says that is what it is, and where nothing says it is something else.
 *
 *   knownGuess(table)   { kind, sure } or null. sure: false where it could be sales and nothing says so
 * Pure.
 */
import { OVER } from "./built/sheet_lines.js";
import { dayIn, fold } from "./ontology.js";

const RX = {
  customer: /\b(?:customer|cust|client|sold to|bill to|account)\b/, supplier: /\b(?:supplier|vendor|payee|bought from)\b/, date: /\bdate\b|^(?:day|when|invoiced|posted)$/, item: /\b(?:item|product|sku|part|description|material|service|style|what)\b/,
  amount: /\b(?:amount|total|ext(?:ended)?(?: price)?|sales|revenue|net|line total|subtotal|cost|value)\b/, qty: /\b(?:qty|quantity|units|count|pcs|pieces|cases|ordered)\b/, invoice: /\b(?:invoice|inv|bill|transaction)\b(?!.*\b(?:total|amount)\b)|^num$|^no\.?$/,
  owed: /\b(?:balance|open amount|amount due|due date|paid|owed|current|past due|over 90|days late)\b/, bank: /\b(?:debit|credit|withdrawals?|deposits?|balance|money in|money out)\b/, count: /\b(?:on hand|counted|count|qty|quantity|in stock)\b/,
};
/** How many there are, headed by where they stand or in plain words: "On shelf", "In the bins", "At North yard", "Left". Only ever believed over figures. What is ordered, promised or away is none. */
const THERE = /^(?:(?:on|in|at) (?:the )?(?!(?:order|orders|transit|hold|use|loan|rent|hire|production|progress|process|route|site|date|time|repair|service|the way|way|po|water|stock|hand)\b)\p{L}[\p{L}\d ]*|(?:we )?(?:have|got)|left|here)$/u;
/** A heading no invoice line has: what is to be done, who does it, where it stands. */
const OTHER = /\b(?:promis\w*|status|stage|quoted?|job|work order|machine|operator|hours|hrs|sample|reason|rma|need(?:ed)?(?: by)?|expected|estimate|valid|follow ?up|won|pick ?up|rent\w*|route|driver|done|press|mold|die|return\w*|deposit|out on|back on|defect|start|finish|warranty|claim|probability|next step)\b/;
const SAYS = {
  invoices: /\b(?:sales|billed|orders export|inv|invoices?|invoiced|sold|revenue)\b/, bills: /\b(?:bills?|purchases?(?! orders?)|expenses?|payables?|vendor invoices|supplier invoices|a\/?p|bought)\b/, receivables: /\b(?:ag(?:e)?ing|aged|receivables?|a\/?r|owed|owing|owes?|open invoices|unpaid|collections|open balances?)\b/,
  purchase_orders: /\b(?:pos?|purchase orders?|p\.o\.?s?|on order|ordered|incoming)\b/, stock_count: /\b(?:inventory|stock|on hand|count|cycle count)\b/, statement: /\b(?:bank|stmts?|statements?|checking|credit card|transactions|activity|account \d+)\b/,
};
const NOT = /\b(?:quotes?|quoted|estimates?|jobs?|backlog|board|samples?|returns?|routes?|rentals?|deposits?|commissions?|warranty|claims?|leads?|pipeline|complaints?|consign\w*|budget|forecast|targets?|goals?|log)\b/;

/** Headings as the books of a Spanish-speaking shop print them, in the words the importers know. */
const ES = { factura: "invoice", fecha: "date", cliente: "customer", producto: "product", articulo: "item", cantidad: "qty", cant: "qty", precio: "price", importe: "amount", proveedor: "supplier", saldo: "balance", existencia: "on hand", descripcion: "description" };
/** "InvoiceDate" and "invoice_date" say what "Invoice Date" does. */
const MEANT = [[/^(?:how (?:many|much)|line ?item quantity)$/, "qty"], [/^(?:comes to|came to|line amount)$/, "amount"], [/^(?:still )?ow(?:es|ing)$|^open balance$|^open$/, "balance"], [/^(?:unit amount|paid each|line ?item price)$/, "price each"], [/^line ?item name$/, "item name"], [/^(?:rec ?d|rcv ?d)$/, "received qty"], [/^post date$/, "posted"]];
const wordsIn = (h) => MEANT.reduce((w, [rx, is]) => (rx.test(w) ? is : w), fold(String(h ?? "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2").normalize("NFD").replace(/\p{M}/gu, "")).replace(/[._#:'’/]+/g, " ").replace(/\s+/g, " ").trim().split(" ").map((w) => (Object.hasOwn(ES, w) ? ES[w] : w)).join(" "));
const ISNT = /^(?:-+|–|—|n\/?a|tb[ad]|\?+)$/i, NUMBER = /^\(?-?\p{Sc}?\s*-?[\d,]*\.?\d+\)?(?:\s*(?:ea|pcs?|units?|cs|lbs?))?$/iu;
const num = (v) => { const x = Number(String(v).replace(/[^\d.()-]/g, "").replace(/^\((.*)\)$/, "-$1")); return Number.isFinite(x) ? x : null; };
/** Each column of a table: its heading in plain words, and what stands under it. */
function columnsOf({ heads, body }) {
  return heads.map((h, i) => {
    const vs = body.map((r) => String(r.cells[i] ?? "").trim()).filter((v) => v && !ISNT.test(v)), share = (f) => vs.length > 0 && vs.filter(f).length >= vs.length * 0.9;
    return { i, h: wordsIn(h), raw: h, number: share((v) => NUMBER.test(v)), some: vs.length > 0, vs, day: share((v) => dayIn(v, null) || dayIn(v, "d")) && !share((v) => /^\d+(?:\.\d+)?$/.test(v)) };
  }).filter((c) => c.h && c.some);
}
/** Who a bill is from, where the heading names no supplier: only believed on a table that is bills by everything else. */
const PARTY = /^(?:from|mill|company|who|name|(?:contact|billing) name|paid to|terminal)$/;
/** Who bought, the same way: only on a table that is sales, or what is owed, by everything else. */
const BUYER = /^(?:who|name|boat|for|(?:contact|billing) name|contact)$/;
/** How many times how much is the amount beside it, on nearly every line: only lines of something bought or sold do that. */
function multiplies(cols, body) {
  const ns = cols.filter((c) => c.number && !c.day), qs = ns.filter((c) => /\b(?:qty|quantity|units?|pcs|pieces|cases|bags|pairs|sheets|rolls|shipped|ordered|gal(?:lons?)?|lbs?|kg|tons?|ft|feet|yds?|yards|hours|hrs)\b/.test(c.h) && !/\b(?:price|cost|rate|amount)\b/.test(c.h)), ps = ns.filter((c) => /\b(?:price|rate|each|cost|unit)\b/.test(c.h)), at = (r, c) => num(r.cells[c.i] ?? "");
  for (const q of qs) for (const p of ps) for (const a of ns) {
    if (new Set([q, p, a]).size < 3) continue; const rs = body.filter((r) => [q, p, a].every((c) => String(r.cells[c.i] ?? "").trim()));
    if (rs.length > 1 && rs.length * 2 > body.length && rs.filter((r) => Math.abs(at(r, q) * at(r, p) - at(r, a)) < 0.02 * Math.abs(at(r, a)) + 0.02).length >= rs.length * 0.9) return { q, p, a };
  }
  return null;
}
/** Each balance is the one before and this line's money: nothing but an account does that. */
function runs(cols, body) {
  const bal = cols.find((c) => /\bbalance\b/.test(c.h) && c.number); if (!bal || body.length < 3) return false;
  const money = cols.filter((c) => c !== bal && c.number && !c.day); let ok = 0;
  for (let k = 1; k < body.length; k += 1) { const v = (c, r) => num(r.cells[c.i] || "0") ?? 0, step = Math.abs(v(bal, body[k]) - v(bal, body[k - 1])); if (money.some((c) => [body[k], body[k - 1]].some((r) => Math.abs(Math.abs(v(c, r)) - step) < 0.011))) ok += 1; }
  return ok >= (body.length - 1) * 0.9;
}

/** Headings no invoice line has, and nothing on it that says it was billed: work under way, whatever its prices, and never sales. */
export const notSales = (t) => { const hs = t.table.heads.map(wordsIn); return hs.some((h) => OTHER.test(h)) && !hs.some((h) => /\b(?:invoice|inv|order|transaction|receipt)\b/.test(h)) && !SAYS.invoices.test(fold(`${t.file} ${t.tab ?? ""} ${t.title ?? ""}`).replace(/[_-]/g, " ")); };
/** A column called Balance that doesn't run on from line to line, on a sheet nothing calls a statement: what each customer still has to pay, and no bank account. */
export const notBank = (t) => { const cols = columnsOf(t.table); return cols.some((c) => /\bbalance\b/.test(c.h) && c.number) && !runs(cols, t.table.body) && !SAYS.statement.test(fold(`${t.file} ${t.tab ?? ""} ${t.title ?? ""}`).replace(/[_-]/g, " ")); };
export function knownGuess(t) {
  const table = t.table; if (table.way) return null;
  const cols = columnsOf(table), heads = table.heads.map(wordsIn).filter(Boolean), other = heads.some((h) => OTHER.test(h)), dated = cols.some((c) => c.day && !/\b(?:due|paid|promis\w*|expected|need\w*|valid|expir\w*)\b/.test(c.h));
  const has = (k) => (k === "date" ? dated || heads.some((h) => RX.date.test(h)) : heads.some((h) => RX[k].test(h)) || (k === "count" && cols.some((c) => c.number && !c.day && THERE.test(c.h))));
  const above = table.above.flatMap((r) => r.cells).filter(Boolean).join(" . "), said = fold(`${t.file} . ${t.tab ?? ""} . ${above}`.replace(/([a-z])([A-Z])/g, "$1 $2")).replace(/[_-]/g, " "), says = (k) => SAYS[k].test(said), never = NOT.test(said);
  // what each customer owes by how late it is, or an invoice a line with what is left of it
  const late = heads.filter((h) => LATE.test(h)).length > 2;
  if (late && !has("item")) return { kind: "receivables", sure: true };
  const buyer = has("customer") || heads.some((h) => BUYER.test(h)), stated = heads.some((h) => /\b(?:invoice|inv|bill no|ticket)\b/.test(h));
  if (buyer && stated && heads.includes("balance") && !has("item") && !has("supplier") && (says("receivables") || heads.some((h) => /\bdue\b/.test(h)))) return { kind: "receivables", sure: true };
  const po = heads.some((h) => /^(?:po|purchase order|p o)\b/.test(h)), times = multiplies(cols, table.body);
  if (dated && !heads.some((h) => RX.customer.test(h) && !/^account(?: (?:number|no))?$/.test(h)) && !has("qty") && runs(cols, table.body)) return { kind: "statement", sure: true };
  if (says("statement") && dated && (has("bank") || has("amount")) && !has("customer") && !has("qty") && !never) return { kind: "statement", sure: true };
  // bought: how many, what each cost and what it came to, under a number and a day, from somebody
  if (times && dated && !has("customer") && !po && !never && (has("supplier") || (says("bills") && (heads.some((h) => PARTY.test(h)) || table.heads.includes(OVER)))) && heads.some((h) => /\b(?:invoice|inv|bill|document|doc|ref|num|slip|bol)\b/.test(h))) return { kind: "bills", sure: true };
  // the same of what was sold, where the file or the report says it is
  if (times && dated && !po && !never && buyer && !has("supplier") && says("invoices") && !says("bills") && heads.some((h) => /\b(?:invoice|inv|num|ticket|order)\b/.test(h))) return { kind: "invoices", sure: true };
  if (po && !has("customer") && has("qty") && (has("supplier") || heads.some((h) => PARTY.test(h))) && !says("bills") && !heads.some((h) => /\b(?:invoice|inv)\b/.test(h))) return { kind: "purchase_orders", sure: true };
  if (says("purchase_orders") && /\bpos?\b|\bon order\b/.test(said) && !has("customer") && has("qty") && heads.some((h) => PARTY.test(h)) && !says("bills") && !says("invoices")) return { kind: "purchase_orders", sure: true };
  if (has("supplier") && !has("customer")) {
    if (says("purchase_orders") && !says("bills") && has("item") && has("qty") && (po || has("date") || heads.some((h) => /\border(?:ed)?\b/.test(h)))) return { kind: "purchase_orders", sure: true };
    if (has("date") && has("amount") && !never && !po && (says("bills") || heads.some((h) => /\b(?:bill|invoice|inv)\b/.test(h)))) return { kind: "bills", sure: true };
    return null;
  }
  if (says("statement") && has("date") && (has("bank") || has("amount")) && !has("customer") && !has("qty") && !never) return { kind: "statement", sure: true };
  if (says("receivables") && has("customer") && has("date") && has("invoice") && !has("item") && has("owed")) return { kind: "receivables", sure: true };
  // named for it, whatever is missing: its importer says what, and the owner reads that
  if (says("receivables") && has("customer") && heads.some((h) => /^(?:current|1 ?- ?30|total)$/.test(h))) return { kind: "receivables", sure: true };
  const counts = heads.some((h) => /\b(?:count(?:ed)?|on hand)\b/.test(h) && !/\bby\b/.test(h));
  if (counts && (says("stock_count") || heads.some((h) => /\bon hand\b/.test(h))) && !has("customer") && !has("supplier") && !dated && !heads.some((h) => /\b(?:reorder|min|max|par|order)\b/.test(h))) return { kind: "stock_count", sure: true };
  if (says("stock_count") && has("item") && has("count") && /\bcount(?:ed)?\b/.test(said) && !has("customer") && !has("amount") && !other) return { kind: "stock_count", sure: true };
  if (/\bsales by (?:customer|product|item)\b/.test(said) && has("date") && has("amount") && has("item")) return { kind: "invoices", sure: true };
  const invoice = heads.some((h) => /\b(?:invoice|inv)\b/.test(h)), money = has("amount") || (has("qty") && heads.some((h) => /\b(?:price|rate|each)\b/.test(h)));
  if (!has("customer") || !money || !has("date")) return null;
  if ((never || other) && !(says("invoices") && invoice)) return null;
  if (times && has("item") && !never && heads.some((h) => /\b(?:order|doc|document|num|ref)\b/.test(h))) return { kind: "invoices", sure: invoice || says("invoices") };
  if (invoice || says("invoices")) return { kind: "invoices", sure: true };
  return has("qty") && has("item") ? { kind: "invoices", sure: false } : null;
}

/** How late: "Current", "31 - 60", "Over 90". */
const LATE = /^(?:current|\d+ ?(?:-|to) ?\d+(?: days)?|(?:over|>) ?\d+(?: days)?|\d+ ?(?:\+|and over))$/;
/** What a list kept as their own goes by the name of, or null: said on its line, so that nobody takes it for counted. */
export function goesBy(t) {
  const above = t.table.above.flatMap((r) => r.cells).filter(Boolean).join(" . "), said = fold(`${t.file} . ${t.tab ?? ""} . ${above}`.replace(/([a-z])([A-Z])/g, "$1 $2")).replace(/[_-]/g, " ");
  if (t.table.way) return t.table.heads.some((_, i) => new Set(t.table.body.map((r) => wordsIn(r.cells[i])).filter((v) => LATE.test(v))).size > 2) ? "receivables" : null;
  if (NOT.test(said)) return null;
  const cols = columnsOf(t.table), figures = cols.filter((c) => c.number && !c.day), heads = cols.map((c) => c.h), who = heads.some((h) => RX.customer.test(h) || BUYER.test(h)); if (!figures.length) return null;
  if (SAYS.receivables.test(said) && who) return "receivables";
  if (SAYS.bills.test(said) && cols.some((c) => c.day)) return "bills"; if (SAYS.purchase_orders.test(said) && figures.some((c) => /\b(?:qty|quantity)\b/.test(c.h))) return "purchase_orders";
  if (SAYS.invoices.test(said) && cols.some((c) => c.day)) return "invoices"; if (SAYS.stock_count.test(said) && !cols.some((c) => c.day)) return "stock_count";
  // how many of each thing, what one cost and what they are worth together
  const m = multiplies(cols, t.table.body); return m && !cols.some((c) => c.day) && /\b(?:value|worth|ext\w*)\b/.test(m.a.h) ? "stock_count" : null;
}

// ── the same table under the names its importer knows ──
/** What each column of a kind is called, in the order they are looked for: [name, what its heading says, what stands under it, what its heading never says]. */
const COLS = {
  invoices: [["Invoice Date", /\b(?:invoice|inv|posted|sold|sale|date|day|shipped|billed)\b/, "day", /\b(?:due|paid|promis\w*|expected|need\w*|received)\b/], ["Customer", RX.customer, "words", /\b(?:number|no|id|code|phone|po)\b/], ["Item", RX.item, "words", /\b(?:number|no|code|type|class)\b/], ["Qty", /\b(?:qty|quantity|units?|pcs|pieces|cases|shipped|sold)\b/, "number", /\b(?:price|cost|total|amount)\b/], ["Line Total", /\b(?:ext(?:ended)?|line total|amount|amt|total|net|sales|revenue)\b/, "number", /\b(?:unit|each|qty|tax|freight|cost)\b/], ["Unit Price", /\b(?:price|rate|each)\b/, "number", /\b(?:ext(?:ended)?|total)\b/], ["Invoice Number", /\b(?:invoice|inv|doc ?no|document|transaction|num|number|ref|no)\b/, "code", /\b(?:customer|date|po|item)\b/]],
  bills: [["Bill Date", /\b(?:bill|invoice|inv|date|day|received)\b/, "day", /\b(?:due|paid)\b/], ["Vendor", RX.supplier, "words", /\b(?:number|no|id|code)\b/], ["Item", RX.item, "words", /\b(?:number|no|code|type)\b/], ["Qty", /\b(?:qty|quantity|units?|pcs|pieces)\b/, "number", /\b(?:price|cost|total)\b/], ["Amount", /\b(?:ext(?:ended)?|amount|amt|total|net)\b/, "number", /\b(?:unit|each|tax|freight)\b/], ["Unit Cost", /\b(?:cost|price|rate|each)\b/, "number", /\b(?:ext(?:ended)?|total)\b/], ["Bill Number", /\b(?:invoice|inv|bill|num|number|ref|no)\b/, "code", /\b(?:vendor|supplier|date|po|item)\b/]],
  purchase_orders: [["Order Date", /\b(?:order(?:ed)?|placed|po|date)\b/, "day", /\b(?:due|expected|eta|arriv\w*|promis\w*|need\w*|received)\b/], ["Received Date", /\b(?:received|arrived|came in)\b/, "day", null], ["Supplier", RX.supplier, "words", /\b(?:number|no|id|code)\b/], ["Item", RX.item, "words", /\b(?:number|no|code|type)\b/], ["Qty Received", /\b(?:rec(?:ei)?v?e?d|rec d|rcvd|arrived|came in|got|in so far)\b/, "number", null], ["Qty Ordered", /\b(?:order(?:ed)?|qty|quantity|units?)\b/, "number", /\b(?:cost|price|amount|total|open|left)\b/], ["Unit Cost", /\b(?:cost|price|each)\b/, "number", /\b(?:ext(?:ended)?|total)\b/], ["PO Number", /\b(?:po|order|number|no|ref)\b/, "code", /\b(?:item|part|supplier|vendor|date)\b/]],
  statement: [["Date", /\b(?:date|posted|day|posting)\b/, "day", null], ["Description", /\b(?:description|details?|memo|payee|transaction|narrative|what)\b/, "words", null], ["Balance", /\bbalance\b/, "number", null], ["Debit", /\b(?:debits?|withdrawals?|money out|out|paid out)\b/, "number", null], ["Credit", /\b(?:credits?|deposits?|money in|in|paid in)\b/, "number", null], ["Amount", /\bamount\b/, "number", null]],
  receivables: [["Invoice Number", /\b(?:invoice|inv|bill|ticket|num|number|no)\b/, "code", /\b(?:date|total|amount|customer|account)\b/], ["Due Date", /\bdue\b/, "day", null], ["Date", /\b(?:date|invoiced|billed|finished|day)\b/, "day", /\bdue\b/], ["Customer", RX.customer, "words", /\b(?:number|no|id)\b/], ["Open Balance", /\b(?:balance|open|left)\b/, "number", null], ["Amount", /\b(?:amount|total)\b/, "number", null]],
  stock_count: [["Count Date", /\b(?:date|day|counted|as of)\b/, "day", null], ["Description", RX.item, "words", /\b(?:number|no|code|type)\b/], ["Item Code", /\b(?:item|part|sku|code|product)\b/, "code", null], ["On Hand", RX.count, "number", null]],
};
/** What stands on a line of sales or bills beside what was sold. */
const ASIDE = /\b(?:type|status|terms?|rep|salesperson|by|notes?|memo|class|unit|uom|u m|code|id|city|state|via|account|bin|location|number|no)\b/;
const LEAST = { invoices: ["Invoice Date", "Customer", "Item", "Line Total"], bills: ["Bill Date", "Vendor", "Amount"], purchase_orders: ["Order Date", "Supplier", "Qty Ordered"], statement: ["Date"], stock_count: ["Count Date", "On Hand"], receivables: ["Invoice Number", "Open Balance"] };
/**
 * The table with each column under the one name its importer has for it, days written one way and nothing where nothing was: { rows, as: [[theirs, ours]], none: nothing has come in yet, on: the day the title gives },
 * or null where a column it can't do without isn't there, or two could be it: why is told which, { none: [ours] } or { name: ours, two: [theirs] }.
 */
export function named(t, kind, { dayOf, nothingCame = false, said = null, why = () => {} }) {
  const { heads, body } = t.table, want = COLS[kind]; if (!want) return null;
  const cols = columnsOf(t.table);
  const out = new Map(), used = new Set(), put = (name, c) => { out.set(name, c); used.add(c.i); };
  // what multiplies is how many, at what and what it came to, whatever it is headed
  const by = kind === "invoices" || kind === "bills" ? multiplies(cols, body) : null; if (by) { put("Qty", by.q); put(kind === "bills" ? "Unit Cost" : "Unit Price", by.p); put(kind === "bills" ? "Amount" : "Line Total", by.a); }
  for (const [name, is, sort, not] of want) {
    if (out.has(name)) continue;
    const free = cols.filter((c) => !used.has(c.i) && (sort === "day" ? c.day : sort === "number" ? c.number && !c.day : sort === "words" ? !c.number && !c.day && c.raw !== OVER : !c.day)); let fits = free.filter((c) => (is.test(c.h) || (name === "On Hand" && THERE.test(c.h))) && !not?.test(c.h));
    // a line with only one day on it that isn't when it is due, and what it is from or for
    if (!fits.length && by && sort === "day") fits = free.filter((c) => !not?.test(c.h));
    if (!fits.length && by && name === "Vendor") fits = free.filter((c) => PARTY.test(c.h));
    if (!fits.length && by && name === "Customer") fits = free.filter((c) => BUYER.test(c.h));
    if (!fits.length && kind === "purchase_orders" && name === "Supplier") fits = free.filter((c) => PARTY.test(c.h));
    if (!fits.length && by && name === "Item") { const left = free.filter((c) => !ASIDE.test(c.h) && !RX.customer.test(c.h) && !RX.supplier.test(c.h) && !PARTY.test(c.h) && new Set(c.vs.map(fold)).size > 1); if (left.length === 1) fits = left; }
    if (!fits.length) continue;
    // two that could be it: the one whose heading says it outright, the one that says it in words and not as a code, and else nobody can tell
    const sure = fits.filter((c) => c.h === name.toLowerCase()), told = name === "Item" ? fits.filter((c) => /\b(?:description|name|product|service)\b/.test(c.h) && !/\b(?:id|code)\b/.test(c.h)) : [], one = fits.length === 1 ? fits[0] : sure.length === 1 ? sure[0] : told.length === 1 ? told[0] : sort === "code" || !LEAST[kind].includes(name) ? fits[0] : null; if (!one) { why({ name, two: fits.map((c) => c.raw) }); return null; }
    put(name, one);
  }
  // each customer's name on a line alone over what they bought, as the books print it
  const over = heads.indexOf(OVER), who = by && /\bby (?:item|product)\b/.test(fold(t.table.above.flatMap((r) => r.cells).join(" "))) ? "Item" : kind === "invoices" ? "Customer" : "Vendor"; if ((kind === "invoices" || kind === "bills") && !out.has(who) && over >= 0 && body.filter((r) => r.cells[over]).length > body.length * 0.9) out.set(who, { i: over, raw: null });
  // counted on the day the sheet's own title says
  const on = kind === "stock_count" && !out.has("Count Date") && said ? said : null;
  if (kind === "stock_count" && !out.has("Description") && !out.has("Item Code")) { why({ none: ["Description"] }); return null; }
  const none_ = LEAST[kind].filter((k) => !out.has(k) && !(on && k === "Count Date")); if (none_.length) why({ none: none_ });
  if (LEAST[kind].some((k) => !out.has(k) && !(on && k === "Count Date")) || (kind === "statement" && !out.has("Amount") && !(out.has("Debit") && out.has("Credit")))) return null;
  const names = [...out.keys()], none = kind === "purchase_orders" && nothingCame && !out.has("Qty Received") && !out.has("Received Date");
  return { rows: [[...names, ...(none ? ["Qty Received"] : []), ...(on ? ["Count Date"] : [])], ...body.map((r) => [...names.map((k) => { const v = String(r.cells[out.get(k).i] ?? "").replace(/\s+/g, " ").trim(); return ISNT.test(v) ? "" : /Date/.test(k) ? dayOf(v) ?? v : v; }), ...(none ? ["0"] : []), ...(on ? [on] : [])])], as: [...out].filter(([k, c]) => c.raw && fold(c.raw) !== fold(k) && (LEAST[kind].includes(k))).map(([k, c]) => [c.raw, k]), none, on };
}
