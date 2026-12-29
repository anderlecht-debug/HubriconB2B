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
  invoices: /\b(?:sales|invoices?|invoiced|sold|revenue)\b/, bills: /\b(?:bills?|purchases?(?! orders?)|expenses?|payables?|vendor invoices|supplier invoices|a\/?p|bought)\b/, receivables: /\b(?:ag(?:e)?ing|aged|receivables?|a\/?r|owed|owing|owe|open invoices|unpaid|collections)\b/,
  purchase_orders: /\b(?:pos?|purchase orders?|p\.o\.?s?|on order)\b/, stock_count: /\b(?:inventory|stock|on hand|count|cycle count)\b/, statement: /\b(?:bank|statement|checking|credit card|transactions|activity|account \d+)\b/,
};
const NOT = /\b(?:quotes?|quoted|estimates?|jobs?|backlog|board|samples?|returns?|routes?|rentals?|deposits?|commissions?|warranty|claims?|leads?|pipeline|complaints?|consign\w*|budget|forecast|targets?|goals?|log)\b/;

export function knownGuess(t) {
  const table = t.table; if (table.way) return null;
  const heads = table.heads.map((h) => fold(String(h ?? "")).replace(/_+/g, " ").replace(/[.#:]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean), has = (k) => heads.some((h) => RX[k].test(h)), other = heads.some((h) => OTHER.test(h));
  const above = table.above.flatMap((r) => r.cells).filter(Boolean).join(" . "), said = fold(`${t.file} . ${t.tab ?? ""} . ${above}`).replace(/[_-]/g, " "), says = (k) => SAYS[k].test(said), never = NOT.test(said);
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
