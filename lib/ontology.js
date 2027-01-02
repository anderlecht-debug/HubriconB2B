/**
 * The ontology: the map of a business that everything Hubris builds stands on (docs/build/ONTOLOGY.md). Hagen,
 * 2026-12-19: a map of each business's real things, how they connect, and the actions possible on them, the way
 * Palantir's Ontology works ("objects, properties, and links", with actions written back, Palantir docs, Ontology
 * overview), for manufacturers, wholesalers and makers. Every business gets the same map; nothing here is written for
 * one client (docs/foundation/COMPANY.md, "The one rule").
 *
 *   THINGS                       each kind of thing: its name, what it means, where it comes from, its key and title,
 *                                its properties (type, unit, meaning). Most stand on a table of lib/model.js; supplier
 *                                is worked out from the bills, purchase orders and stock count; agreed price, quote,
 *                                job and material are filled by what the owner enters in Hubris (setup.entered)
 *   LINKS                        how two kinds of thing connect: which way it reads in plain words, how many on each
 *                                side, and what is matched
 *   ACTIONS                      what can be done to a thing: its inputs, and what it writes. Hubricon only or a draft,
 *                                never a send, a charge or a change to the owner's books (FDE.md, "The connector's
 *                                building blocks")
 *   ontologyOf(inputs, asOf)     one business's map, worked out once per call: things(kind), get(kind, key),
 *                                linked(kind, key, link), walk(start, path), describe()
 *   checkAction(name, target, args, ont)   an action as asked, checked against the map: { action } or { say }
 *   applyAction(action, { id, day })       what the checked action writes: { entry } (a new thing entered), { set }
 *                                (a property of an entered thing) or { hand } (a draft or a watch, handed to the part
 *                                that keeps it: lib/mcp/drafts.js, lib/own.js), and always a { log } line of who
 *                                did what to which thing on what day
 *   checkKind, defineKind        a kind of thing only one business has (a machine, a mold), checked, then added to its
 *                                setup; checkEntry checks one thing of it. SHARED and mapShape(setup) are a map's shape
 *                                (its kinds, links and how to read them) without reading a file
 *   WHO                          which roles may take each action (lib/access.js ROLES)
 *
 * Pure: no clock, no storage, no network. Nothing here sends, charges or changes an account.
 */
import { nameSaid } from "./notes.js";
import { OFF, offValues } from "./off_screen.js";
import { TABLES, tablesOf, asOfOf } from "./model.js";
import { billsSaid, reachSaid } from "./waiting.js";
import { MAX_ALIASES, apartKey, joinedRows, joins, onceFor, resolveInputs } from "./resolve.js";
import { fold } from "./trade_words.js";
import { aiFields, aiText } from "./ai_words.js";
import { nameOf, srcSaid } from "./cite.js";
import { doubtsIn } from "./line_names.js";
import { papersOf } from "./orders.js";
import { firstFile } from "./file_history.js";
import { parseDate } from "./bank.js";
import { keptGroup, SORTED } from "./sort_text.js";
import { usdEach } from "./unit_cost.js";
import { ON_ORDER, STANDS } from "./rhythm.js";
import { stillOpen } from "./still_open.js";
import { isStamp, withTime } from "./day_time.js";
import { spelled } from "./spelled.js";
export { apartKey };

const DAY = 86400000;
const dayNo = (iso) => Math.floor(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY);
export const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(dayNo(v) * DAY).toISOString().slice(0, 10) === v;
const median = (xs) => { const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
export { fold };
const tidy = (s, max) => (typeof s === "string" ? s.replace(/[ \t\r\n]+/g, " ").trim().slice(0, max) : "");

const F = (type, unit, means) => ({ type, unit, means });
const T = "text", N = "number", D = "date", Y = "yes/no";
const fieldsOf = (table) => TABLES[table].fields;

/** What a thing entered in Hubris rests on, in place of a file's lines. */
const ENTERED = "entered in Hubris";
/** At most this many of one kind of thing entered by hand (kept in the setup until a table of its own is needed). */
export const MAX_ENTERED = 500;
/** A quote has several lines, so quote lines have room for ten on each of the 500 quotes. */
const MAX_ENTERED_OF = { quote_line: 5000 };
/** At most this many of this kind entered by hand. */
export const maxEntered = (kind) => (Object.hasOwn(MAX_ENTERED_OF, kind) ? MAX_ENTERED_OF[kind] : MAX_ENTERED);
/** Things of a business's own kinds, all of them together: a sheet fills a kind at once (lib/own_sheet.js). */
export const MAX_OWN_THINGS = 20000;
/** How many more things of its own kinds a business can keep. */
export const roomOf = (ont) => Math.max(0, MAX_OWN_THINGS - Object.keys(ont.kinds).filter((k) => ont.kinds[k].own).reduce((t, k) => t + ont.things(k).length, 0));
export { MAX_ALIASES };

/** An order goes by its customer and its number together, since two customers can share a number. */
const orderKey = (account, number) => `${fold(account).replace(/\|/g, "/")}|${fold(number)}`;

// ── things ──
/**
 * Each kind of thing. table: the lib/model.js table it stands on; rows(t): worked out here instead; entered: filled
 * by what the owner enters. key(row) and title(row) name one thing of the kind. needs: the file that would fill it.
 */
export const THINGS = {
  customer: {
    name: "Customer", plural: "Customers", means: TABLES.accounts.means, from: "invoices", table: "accounts",
    key: (r) => fold(r.account), title: (r) => r.account,
  },
  item: {
    name: "Item", plural: "Items", means: "Each item you sell or buy: how much, to how many customers, at what price and cost. A material you only buy is an item too.",
    from: "invoices",
    fields: { ...TABLES.items.fields, sold: F(Y, null, "yes when your invoices sell it; no for an item you only buy"), list_price_usd: F(N, "$", "the price you set for it in Hubris, for whoever has no agreed price"), product_line: F(T, null, "the category your own sales file gives it, as written there, or the product line you set"), box_of: F(N, "units", "how many you sell come in one box, as you set it") },
    rows(t) {
      const line = t.categories(), sold = t.rows("items").map((r) => ({ ...r, sold: true, product_line: line.get(fold(r.code ?? r.item)) ?? null, list_price_usd: null, box_of: null }));
      const have = new Set(sold.map((r) => fold(r.code ?? r.item)));
      const bought = new Map();
      for (const b of [...t.rows("bills")].sort((x, y) => (x.date < y.date ? -1 : 1))) {
        const k = fold(b.code ?? b.item);
        if (!k || have.has(k)) continue;
        const x = bought.get(k) ?? { item: b.item ?? b.code, code: b.code ?? null, cost: null, supplier: null, lines: [] };
        if (!b.credit && b.unit_cost_usd > 0) x.cost = b.unit_cost_usd;
        x.supplier = b.supplier ?? x.supplier;
        x.lines.push(...(b._cite?.lines ?? []));
        bought.set(k, x);
      }
      const blank = Object.fromEntries(Object.keys(TABLES.items.fields).map((f) => [f, null]));
      return [...sold, ...[...bought.values()].map((x) => ({ ...blank, item: x.item, code: x.code, accounts: 0, lines: 0, last_cost_usd: x.cost, supplier: x.supplier, sold: false, product_line: null, list_price_usd: null, box_of: null, _cite: { file: t.files.bills, lines: x.lines.slice(-3), of: x.lines.length } }))];
    },
    key: (r) => fold(r.code ?? r.item), title: (r) => r.item,
  },
  price: {
    name: "Price", plural: "Prices", means: TABLES.prices.means, from: "invoices", table: "prices",
    key: (r) => `${fold(r.account)}|${fold(r.code ?? r.item)}|${r.from}`, title: (r) => `${r.item} for ${r.account}, from ${r.from}`,
  },
  order: {
    name: "Order", plural: "Orders", means: TABLES.orders.means, from: "invoices", table: "orders",
    // two customers can carry the same invoice number, so an order is its customer and its number
    key: (r) => orderKey(r.account, r.order), title: (r) => r.order,
  },
  order_line: {
    name: "Order line", plural: "Order lines", means: TABLES.invoice_lines.means, from: "invoices", table: "invoice_lines",
    key: (r) => `line ${r._cite?.lines?.[0]}`, title: (r) => `${r.item} for ${r.account}, ${r.date}`,
  },
  return: {
    name: "Return", plural: "Returns", means: TABLES.returns.means, from: "invoices", table: "returns",
    key: (r) => `line ${r._cite?.lines?.[0]}`, title: (r) => `${r.item} from ${r.account}, ${r.date}`,
  },
  payment: {
    name: "Payment", plural: "Payments", means: TABLES.payments.means, from: "paid dates", table: "payments",
    key: (r) => orderKey(r.account, r.order), title: (r) => `${r.order}, paid ${r.paid}`,
  },
  supplier: {
    name: "Supplier", plural: "Suppliers", means: "Each supplier you buy from: what you buy from it, what you spend, and how long its orders take to arrive.",
    from: "bills",
    fields: {
      supplier: F(T, null, "the supplier, as your bills, purchase orders or stock count name it"),
      items: F(N, "count", "how many different items you buy from it"),
      bills: F(N, "count", "its bill lines, credits left out"),
      spend_usd: F(N, "$", "everything billed by it, less credits"),
      first_bill: F(D, null, "its first bill"),
      last_bill: F(D, null, "its last bill"),
      lead_days: F(N, "days", "its usual days from a purchase order to arrival (2 or more arrived, else empty)"),
      open_orders: F(N, "count", "purchase orders with something on them not yet arrived"),
      bill_days: F(N, "days", "days after the goods its bill comes, as you set it"),
    },
    rows(t) {
      const by = new Map();
      const of = (name) => { const k = fold(name); if (!k) return null; return by.get(k) ?? by.set(k, { supplier: name, items: new Set(), bills: 0, cents: 0, first: null, last: null, leads: [], open: new Set(), lines: [], spare: [] }).get(k); };
      for (const b of t.rows("bills")) {
        const s = of(b.supplier); if (!s) continue;
        s.cents += Math.round((b.amount_usd ?? 0) * 100); s.items.add(fold(b.code ?? b.item));
        if (b.credit) { s.spare.push(...(b._cite?.lines ?? [])); continue; }   // a credit is no bill of theirs
        s.bills += 1;
        if (!s.first || b.date < s.first) s.first = b.date;
        if (!s.last || b.date > s.last) s.last = b.date;
        s.lines.push(...(b._cite?.lines ?? []));
      }
      for (const p of t.rows("purchase_orders")) {
        const s = of(p.supplier); if (!s) continue;
        if (p.code ?? p.item) s.items.add(fold(p.code ?? p.item));
        if (p.lead_days != null) s.leads.push(p.lead_days);
        if (p.open) s.open.add(p.po ? fold(p.po) : `on ${p.ordered}`);
      }
      for (const k of t.rows("stock")) { const s = of(k.supplier); if (s && (k.code ?? k.item)) s.items.add(fold(k.code ?? k.item)); }
      return [...by.values()].map((s) => ({
        supplier: s.supplier, items: s.items.size, bills: s.bills, spend_usd: s.bills || s.spare.length ? s.cents / 100 : null, first_bill: s.first, last_bill: s.last,
        lead_days: s.leads.length >= 2 ? median(s.leads) : null, open_orders: s.open.size, bill_days: null,
        _cite: { file: t.files.bills, lines: (s.lines.length ? s.lines : s.spare).slice(-3), of: s.lines.length + s.spare.length },
      }));
    },
    key: (r) => fold(r.supplier), title: (r) => nameSaid(r.supplier),
  },
  supplier_bill: {
    name: "Supplier bill", plural: "Supplier bills", means: TABLES.bills.means, from: "bills", table: "bills",
    key: (r) => `line ${r._cite?.lines?.[0]}`, title: (r) => `${r.item} from ${nameSaid(r.supplier)}, ${r.date}`,
  },
  stock: {
    name: "Stock", plural: "Stock", means: TABLES.stock.means, from: "stock count", table: "stock",
    key: (r) => fold(r.code ?? r.item), title: (r) => `${r.item} on hand`,
  },
  purchase_order: {
    name: "Purchase order", plural: "Purchase orders", means: TABLES.purchase_orders.means, from: "purchase orders", table: "purchase_orders",
    key: (r) => `line ${r._cite?.lines?.[0]}`, title: (r) => `${r.po ?? "Order"}: ${r.item ?? r.code} from ${nameSaid(r.supplier)}`,
  },
  agreed_price: {
    name: "Agreed price", plural: "Agreed prices", means: "What a customer is meant to pay for an item, from a day: the price you agreed, set beside what your invoices charge.",
    from: "entered", entered: true,
    fields: {
      id: F(T, null, "its number in Hubris"),
      account: F(T, null, "the customer"),
      item: F(T, null, "the item"),
      code: F(T, null, "the item's code, so the price stays with it when the item is renamed"),
      unit_price_usd: F(N, "$", "the unit price agreed"),
      from: F(D, null, "the first day it holds"),
      to: F(D, null, "the last day it holds (empty while it still holds)"),
      note: F(T, null, "anything said with it"),
    },
    required: ["account", "item", "unit_price_usd", "from"],
    key: (r) => r.id, title: (r) => `${r.item} for ${r.account} at $${r.unit_price_usd}`,
  },
  answer: {
    name: "Answer", plural: "Answers", means: "What a customer said when you asked about an order, paying or an item, and the day to look again.",
    from: "entered", entered: true,
    fields: {
      id: F(T, null, "its number in Hubris"),
      account: F(T, null, "the customer"),
      about: F(T, null, "what you asked about: an order, paying or an item"),
      said: F(T, null, "what they said"),
      item: F(T, null, "the item, where it was about one"),
      code: F(T, null, "the item's code"),
      date: F(D, null, "the day they said it"),
      until: F(D, null, "the day to look again"),
    },
    required: ["account", "about", "said"],
    key: (r) => r.id, title: (r) => `${r.account}: ${r.said}`,
  },
  correction: {
    name: "Correction", plural: "Corrections", means: "A supplier's bill or an invoice of yours that is wrong and has to be put right: what is wrong with it, what it is off by, and the day to look again.",
    from: "entered", entered: true,
    fields: {
      id: F(T, null, "its number in Hubris"),
      supplier: F(T, null, "the supplier, where it is their bill"),
      account: F(T, null, "the customer, where it is your invoice"),
      paper: F(T, null, "the bill's or the invoice's number"),
      wrong: F(T, null, "what is wrong with it"),
      item: F(T, null, "the item, where it is about one"),
      code: F(T, null, "the item's code"),
      should_be_usd: F(N, "$", "what one should have cost"),
      amount_usd: F(N, "$", "what it is off by"),
      date: F(D, null, "the day you said so"),
      until: F(D, null, "the day to look again"),
      fixed: F(D, null, "the day it was put right (empty until then)"),
    },
    required: ["wrong"],
    key: (r) => r.id, title: (r) => `${r.supplier ?? r.account}${r.paper ? `, ${r.paper}` : ""}: ${r.wrong}`,
  },
  quote: {
    name: "Quote", plural: "Quotes", means: "Each quote you gave a customer: for what, for how much, and whether it was won.",
    from: "entered", entered: true,
    fields: {
      quote: F(T, null, "its number in Hubris"),
      account: F(T, null, "the customer it went to"),
      date: F(D, null, "the day it was given"),
      item: F(T, null, "the item or work quoted, where it is one of yours"),
      what: F(T, null, "what was quoted, in your words"),
      total_usd: F(N, "$", "what it came to"),
      status: F(T, null, "open, won or lost"),
      decided: F(D, null, "the day it was won or lost"),
      order: F(T, null, "the order it became, once won"),
    },
    required: ["account", "date", "total_usd"],
    choices: { status: ["open", "won", "lost"] },
    key: (r) => r.quote, title: (r) => `${r.quote}: ${r.what ?? r.item ?? "quote"} for ${r.account}`,
  },
  quote_line: {
    name: "Quote line", plural: "Quote lines", means: "Each line of a quote: the item, how many, and at what price, so a quote can hold many items.",
    from: "entered", entered: true,
    fields: {
      id: F(T, null, "its number in Hubris"),
      quote: F(T, null, "the quote it is on"),
      account: F(T, null, "the customer the quote went to"),
      item: F(T, null, "the item, where it is one of yours"),
      code: F(T, null, "the item's code"),
      what: F(T, null, "what is quoted, in your words"),
      qty: F(N, "units", "how many"),
      unit_price_usd: F(N, "$", "the price of one"),
      amount_usd: F(N, "$", "what the line comes to"),
    },
    required: ["quote", "qty"],
    key: (r) => r.id, title: (r) => `${r.quote}: ${r.qty} ${r.what ?? r.item ?? r.code ?? "line"}`,
  },
  job: {
    name: "Job", plural: "Jobs", means: "Each job made to order: for which customer, what is made, when it is due, and when it was done.",
    from: "entered", entered: true,
    fields: {
      job: F(T, null, "its number in Hubris"),
      account: F(T, null, "the customer it is for"),
      item: F(T, null, "what is made, where it is one of your items"),
      what: F(T, null, "what is made, in your words"),
      qty: F(N, "units", "how many"),
      price_usd: F(N, "$", "what the customer pays for it"),
      due: F(D, null, "the day it is due"),
      done: F(D, null, "the day it was done"),
      status: F(T, null, "open or done"),
      order: F(T, null, "the order it was invoiced on"),
    },
    required: ["account", "due"],
    choices: { status: ["open", "done"] },
    key: (r) => r.job, title: (r) => `${r.job}: ${r.what ?? r.item ?? "job"} for ${r.account}`,
  },
  material: {
    name: "Material", plural: "Materials", means: "What one of your items is made of: each material, how much goes into one, and what it costs.",
    from: "entered", entered: true,
    fields: {
      id: F(T, null, "its number in Hubris"),
      made: F(T, null, "the item it goes into"),
      item: F(T, null, "the material, as one of your items or a supplier's"),
      qty_per: F(N, "units", "how much goes into one of the item made"),
      unit_cost_usd: F(N, "$", "its unit cost, where your bills carry none"),
    },
    required: ["made", "item", "qty_per"],
    key: (r) => r.id, title: (r) => `${r.item} in ${r.made}`,
  },
};

/**
 * What the owner may set on a thing that comes from a file, laid over the file's value until the file says otherwise:
 * what the files cannot know (what kind of business a customer is, its terms), the way an edit is written back over a
 * dataset in Palantir's Ontology ("edits are stored separately and merged with the backing data", Palantir docs,
 * Ontology, "Object edits"). Kept in setup.edits: [{ kind, key, property, value, day }], the last for each winning.
 */
export const EDITABLE = { customer: ["kind", "terms_days"], item: ["units", "supplier", "product_line", "box_of"], supplier: ["lead_days", "bill_days"] };
/**
 * What was logged in Hubris and may be put right by hand after: the day a job is due moves when the shop's week does.
 * There is no file under it, so it is changed where it is kept, as a thing of the business's own is.
 */
export const LOGGED = { job: ["due"] };
/** What an action of its own lays over a file's thing, never the plain edit: the price an owner sets on an item (set_price). */
export const LAID = { item: ["list_price_usd"] };
/** What many are filled in at once with a box each (lib/bulk_edit.js, a tool's table). Not an item's units: that is a count from the invoices, and a typed one would stop it. */
export const SHEETS = Object.fromEntries(Object.entries(EDITABLE).map(([k, ps]) => [k, ps.filter((p) => !(k === "item" && p === "units"))]));
/** At most this many edits a business (kept in the setup until a table of its own is needed). */
export const MAX_EDITS = 2000;

/** A kind of thing's properties: its table's fields, or its own. */
export const propertiesOf = (kind) => THINGS[kind].fields ?? fieldsOf(THINGS[kind].table);

/** What fills each empty kind of thing. */
const NEEDS = {
  invoices: "your invoice export",
  "paid dates": "an invoice export with a paid-date column",
  bills: "your supplier bills, with a product code and a unit cost",
  "stock count": "a stock count (one line a product, how many on hand and the day counted) and your supplier bills",
  "purchase orders": "your purchase orders, with the day ordered and the day received",
  entered: "a form in Hubris, or a file of them",
};

// ── links ──
/** The value a row names an item by: its code, or the item whose name it bears, matched to the items you sell. */
const itemOf = (field = "item") => (r, ont) => {
  if (field === "item" && r.code) return fold(r.code);
  const name = r[field];
  return name == null ? null : ont.itemByName(name) ?? fold(name);
};
/** A customer or supplier named in a row, as one name: the crosswalk (setup.aliases) folds every spelling into one. */
const by = (field) => (r, ont) => (r[field] == null ? null : ont.same(field === "account" ? "customer" : field === "supplier" ? "supplier" : null, r[field]));

/** The order a row names, by its customer and its number together: a number alone can be two customers' orders. */
const orderOf = (r, ont) => (r.order == null ? null : orderKey(ont.same("customer", r.account), r.order));

/**
 * Each link: from and to (kinds of thing), says (how it reads from one to the other) and back (the other way), many
 * ("one" or "many" things at the to end for one at the from end; back_many the same the other way), and the values
 * matched: from(row, ont) on the from end equal to to(row, ont) on the to end.
 */
export const LINKS = {
  places: { from: "customer", to: "order", says: "places", back: "placed by", many: "many", back_many: "one", a: by("account"), b: by("account") },
  has_line: { from: "order", to: "order_line", says: "has", back: "is on", many: "many", back_many: "one", a: orderOf, b: (r, ont) => orderOf(r._on || r.order == null ? { ...r, order: r._on ?? `${r.account}, ${r.date}` } : r, ont) },
  line_item: { from: "order_line", to: "item", says: "is for", back: "is on", many: "one", back_many: "many", a: itemOf(), b: (r) => fold(r.code ?? r.item) },
  gave_back: { from: "customer", to: "return", says: "sent back", back: "came back from", many: "many", back_many: "one", a: by("account"), b: by("account") },
  return_item: { from: "return", to: "item", says: "is of", back: "came back on", many: "one", back_many: "many", a: itemOf(), b: (r) => fold(r.code ?? r.item) },
  pays: { from: "customer", to: "price", says: "pays", back: "is paid by", many: "many", back_many: "one", a: by("account"), b: by("account") },
  price_item: { from: "price", to: "item", says: "is for", back: "is sold at", many: "one", back_many: "many", a: itemOf(), b: (r) => fold(r.code ?? r.item) },
  paid: { from: "customer", to: "payment", says: "made", back: "made by", many: "many", back_many: "one", a: by("account"), b: by("account") },
  settles: { from: "payment", to: "order", says: "settles", back: "is settled by", many: "one", back_many: "one", a: orderOf, b: orderOf },
  bought_from: { from: "item", to: "supplier", says: "is bought from", back: "supplies", many: "one", back_many: "many", a: by("supplier"), b: by("supplier") },
  sent: { from: "supplier", to: "supplier_bill", says: "sent", back: "was sent by", many: "many", back_many: "one", a: by("supplier"), b: by("supplier") },
  bill_item: { from: "supplier_bill", to: "item", says: "is for", back: "is billed on", many: "one", back_many: "many", a: itemOf(), b: (r) => fold(r.code ?? r.item) },
  stocked: { from: "item", to: "stock", says: "has", back: "is of", many: "one", back_many: "one", a: (r) => fold(r.code ?? r.item), b: itemOf() },
  ordered_from: { from: "supplier", to: "purchase_order", says: "was sent", back: "went to", many: "many", back_many: "one", a: by("supplier"), b: by("supplier") },
  po_item: { from: "purchase_order", to: "item", says: "is for", back: "is on", many: "one", back_many: "many", a: itemOf(), b: (r) => fold(r.code ?? r.item) },
  agreed: { from: "customer", to: "agreed_price", says: "has", back: "was agreed with", many: "many", back_many: "one", a: by("account"), b: by("account") },
  told_you: { from: "customer", to: "answer", says: "told you", back: "was said by", many: "many", back_many: "one", a: by("account"), b: by("account") },
  bill_wrong: { from: "supplier", to: "correction", says: "has to put right", back: "is with", many: "many", back_many: "one", a: by("supplier"), b: by("supplier") },
  invoice_wrong: { from: "customer", to: "correction", says: "was sent wrong", back: "was sent to", many: "many", back_many: "one", a: by("account"), b: by("account") },
  // the agreed price for the same customer and item as a price paid: what was meant, beside what was charged
  agreed_for: { from: "price", to: "agreed_price", says: "has", back: "is meant for", many: "many", back_many: "many",
    a: (r, ont) => (r.account == null ? null : `${ont.same("customer", r.account)}|${itemOf()(r, ont)}`), b: (r, ont) => (r.account == null ? null : `${ont.same("customer", r.account)}|${itemOf()(r, ont)}`) },
  agreed_item: { from: "agreed_price", to: "item", says: "is for", back: "has agreed", many: "one", back_many: "many", a: itemOf(), b: (r) => fold(r.code ?? r.item) },
  quoted: { from: "customer", to: "quote", says: "was given", back: "went to", many: "many", back_many: "one", a: by("account"), b: by("account") },
  became: { from: "quote", to: "order", says: "became", back: "came from", many: "one", back_many: "one", a: orderOf, b: orderOf },
  quote_has_line: { from: "quote", to: "quote_line", says: "has", back: "is on", many: "many", back_many: "one", a: (r) => (r.quote == null ? null : fold(r.quote)), b: (r) => (r.quote == null ? null : fold(r.quote)) },
  quote_line_item: { from: "quote_line", to: "item", says: "is for", back: "is quoted on", many: "one", back_many: "many", a: itemOf(), b: (r) => fold(r.code ?? r.item) },
  commissioned: { from: "customer", to: "job", says: "has", back: "is for", many: "many", back_many: "one", a: by("account"), b: by("account") },
  makes: { from: "job", to: "item", says: "makes", back: "is made in", many: "one", back_many: "many", a: itemOf(), b: (r) => fold(r.code ?? r.item) },
  invoiced_on: { from: "job", to: "order", says: "was invoiced on", back: "invoiced", many: "one", back_many: "many", a: orderOf, b: orderOf },
  made_of: { from: "item", to: "material", says: "is made of", back: "goes into", many: "many", back_many: "one", a: (r) => fold(r.code ?? r.item), b: itemOf("made") },
  material_item: { from: "material", to: "item", says: "is", back: "is used as", many: "one", back_many: "many", a: itemOf(), b: (r) => fold(r.code ?? r.item) },
};

// ── interfaces ──
/**
 * Interfaces: a shape several kinds share, so a tool, a list or an assistant can work on "every party" or "every line"
 * without naming each kind. Each kind that implements one maps the interface's properties to its own.
 */
export const INTERFACES = {
  party: { name: "Party", means: "Someone the business deals with: a customer or a supplier.", properties: { name: "the name as the files write it", spend_usd: "dollars between you, all time" },
    implements: { customer: { name: "account", spend_usd: "spend_usd" }, supplier: { name: "supplier", spend_usd: "spend_usd" } } },
  line: { name: "Line", means: "One line of a file: an item, how many, on a day.", properties: { date: "the day", party: "the customer or supplier", item: "the item", qty: "how many", amount_usd: "the line's dollars" },
    implements: { order_line: { date: "date", party: "account", item: "item", qty: "qty", amount_usd: "amount_usd" },
      supplier_bill: { date: "date", party: "supplier", item: "item", qty: "qty", amount_usd: "amount_usd" },
      purchase_order: { date: "ordered", party: "supplier", item: "item", qty: "qty" } } },
  deal: { name: "Deal", means: "A price or piece of work agreed with a customer.", properties: { party: "the customer", item: "the item", day: "the day it starts or was given" },
    implements: { agreed_price: { party: "account", item: "item", day: "from" }, quote: { party: "account", item: "item", day: "date" }, job: { party: "account", item: "item", day: "due" } } },
};

/** A thing read through an interface: { kind, key, title, ...the interface's properties }. */
export function asInterface(name, thing) {
  const map = INTERFACES[name]?.implements?.[thing?._kind];
  if (!map) return null;
  return { kind: thing._kind, key: thing._key, title: thing._title, ...Object.fromEntries(Object.entries(map).map(([p, own]) => [p, thing[own] ?? null])) };
}

/** The links that leave or reach a kind of thing, each read from that kind's side: { link, to, says, many, back }. */
export const linksOf = (kind) => linksIn(LINKS, kind);
function linksIn(links, kind) {
  const out = [];
  for (const [name, l] of Object.entries(links)) {
    if (l.from === kind) out.push({ link: name, to: l.to, says: l.says, many: l.many, back: false });
    if (l.to === kind) out.push({ link: name, to: l.from, says: l.back, many: l.back_many, back: true });
  }
  return out;
}

// ── actions ──
const I = (type, means, extra = {}) => ({ type, means, ...extra });
/** What can be wrong with a bill or an invoice. */
export const WRONGS = { twice: "billed twice", price: "wrong price", qty: "wrong quantity", unit: "counted another way", sum: "doesn't add up" };
const WRONG_ON = (no) => ({ wrong: I("text", "what is wrong", { required: true, choices: Object.values(WRONGS) }), paper: I("text", no, { max: 60 }), item: I("text", "the item, if it is about one", { thing: "item" }), should_be_usd: I("number", "what one should have cost"), amount_usd: I("number", "what it is off by"), until: I("date", "the day to look again") });
/**
 * Each action: on (the kind of thing it acts on), means, inputs (each: type, means, required, thing: a kind its value
 * must name, choices), writes ("hubricon": a thing or a property kept in Hubricon; "draft": kept for the owner's tap,
 * nothing leaves), and what it does: fills (enters a new thing of that kind, with the target as its link), sets (a
 * property of the target), or hands (to the part that keeps it).
 */
export const ACTIONS = {
  keep_watch: { on: "*", means: "Watch this and show it on Today on the days chosen.", writes: "hubricon", hands: "lib/own.js keep", inputs: { days: I("text", "the days it shows: every day, or a weekday") } },
  edit: { on: "*", means: "Set what your files cannot say about this, such as what kind of business a customer is.", writes: "hubricon", edits: true,
    inputs: { property: I("text", "what to set", { required: true, max: 40 }), value: I("text", "its value", { required: true, max: 300 }) } },
  add_note: { on: "*", means: "Keep a note on this, for you and Hubris.", writes: "hubricon", hands: "notes", inputs: { words: I("text", "the note", { required: true, max: 1000 }) } },
  draft_note: { on: "customer", means: "Draft a note to this customer. Nothing goes until you tap it.", writes: "draft", hands: "lib/mcp/drafts.js note", inputs: { words: I("text", "what it says", { required: true, max: 1000 }) } },
  draft_price: { on: "customer", means: "Draft a price change for this customer. Nothing changes until you tap it.", writes: "draft", hands: "lib/mcp/drafts.js price", inputs: { item: I("text", "the item", { required: true, thing: "item" }), unit_price_usd: I("number", "the new unit price", { required: true }) } },
  draft_order: { on: "supplier", means: "Draft an order to this supplier. Nothing goes until you tap it.", writes: "draft", hands: "lib/mcp/drafts.js order", inputs: { item: I("text", "the item", { required: true, thing: "item" }), qty: I("number", "how many", { required: true }) } },
  set_agreed_price: { on: "customer", means: "Set the price this customer is meant to pay for an item.", writes: "hubricon", fills: "agreed_price", link: "agreed", inputs: { item: I("text", "the item", { required: true, thing: "item" }), unit_price_usd: I("number", "the unit price agreed", { required: true }), from: I("date", "the first day it holds", { required: true }), note: I("text", "anything said with it", { max: 300 }) } },
  log_quote: { on: "customer", means: "Log a quote you gave this customer.", writes: "hubricon", fills: "quote", link: "quoted", inputs: { date: I("date", "the day it was given", { required: true }), total_usd: I("number", "what it came to", { required: true }), item: I("text", "the item quoted, if it is one of yours", { thing: "item" }), what: I("text", "what was quoted, in your words", { max: 300 }) } },
  mark_quote: { on: "quote", means: "Mark this quote won or lost.", writes: "hubricon", guard: (q) => (q.status && q.status !== "open" ? `This quote is already ${q.status}.` : null), sets: ["status", "decided", "order"], inputs: { status: I("text", "won or lost", { required: true, choices: ["won", "lost"] }), decided: I("date", "the day it was decided", { required: true }), order: I("text", "the order it became", { thing: "order" }) } },
  log_job: { on: "customer", means: "Log a job made to order for this customer.", writes: "hubricon", fills: "job", link: "commissioned", inputs: { due: I("date", "the day it is due", { required: true }), item: I("text", "what is made, if it is one of your items", { thing: "item" }), what: I("text", "what is made, in your words", { max: 300 }), qty: I("number", "how many"), price_usd: I("number", "what the customer pays for it") } },
  finish_job: { on: "job", means: "Mark this job done.", writes: "hubricon", guard: (j) => (j.status === "done" ? "This job is already done." : null), sets: ["status", "done", "order"], fixed: { status: "done" }, inputs: { done: I("date", "the day it was done", { required: true }), order: I("text", "the order it was invoiced on", { thing: "order" }) } },
  reopen_quote: { on: "quote", means: "Put this quote back to open, as if it had not been marked.", writes: "hubricon", guard: (q) => (q.status === "open" ? "This quote is open already." : null), sets: ["status", "decided", "order"], fixed: { status: "open", decided: null, order: null }, inputs: {} },
  reopen_job: { on: "job", means: "Put this job back to open, as if it had not been marked done.", writes: "hubricon", guard: (j) => (j.status === "open" ? "This job is open already." : null), sets: ["status", "done", "order"], fixed: { status: "open", done: null, order: null }, inputs: {} },
  heard_from: { on: "customer", means: "Keep what this customer said when you asked, and the day to look again.", writes: "hubricon", fills: "answer", link: "told_you", inputs: { about: I("text", "what you asked about", { required: true, choices: ["an order", "paying", "an item"] }), said: I("text", "what they said", { required: true, max: 200 }), item: I("text", "the item, if it was about one", { thing: "item" }), until: I("date", "the day to look again") } },
  dispute_bill: { on: "supplier", means: "Keep a bill of theirs that is wrong until it is put right. Nothing is sent to them.", writes: "hubricon", fills: "correction", link: "bill_wrong", inputs: WRONG_ON("the bill's number") },
  fix_invoice: { on: "customer", means: "Keep an invoice to them that is wrong until you have fixed it. Your accounting is not touched.", writes: "hubricon", fills: "correction", link: "invoice_wrong", inputs: WRONG_ON("the invoice's number") },
  mark_fixed: { on: "correction", means: "Mark this put right.", writes: "hubricon", guard: (c) => (c.fixed ? "This one is put right already." : null), sets: ["fixed"], inputs: { fixed: I("date", "the day it was put right", { required: true }) } },
  set_price: { on: "item", means: "Set the price you sell this at from now on. Your quotes fill it in; your accounting is not touched.", writes: "hubricon", lays: { property: "list_price_usd", from: "unit_price_usd" }, inputs: { unit_price_usd: I("number", "the new price of one", { required: true }) } },
  mark_order: { on: "purchase_order", means: "Say what became of this order: it came, it is still coming on a day, or it was canceled.", writes: "hubricon", marks: true, guard: (p) => (p.open || p.expected || p.canceled || p._mark ? null : "This order is in already."), inputs: { did: I("text", "what became of it", { required: true, choices: ["it came", "still coming", "canceled", "as your files have it"] }), day: I("date", "the day it is coming") } },
  add_material: { on: "item", means: "Add a material this item is made of.", writes: "hubricon", fills: "material", link: "made_of", inputs: { item: I("text", "the material", { required: true }), qty_per: I("number", "how much goes into one", { required: true }), unit_cost_usd: I("number", "its unit cost, if your bills carry none") } },
};

/**
 * Which roles may take each action (docs/build/ACCESS.md). One not named here is the owner's and a manager's, so a new
 * action opens to nobody else until it is named.
 */
export const WHO = {
  default: ["owner", "manager"],
  log_quote: ["owner", "manager", "sales", "office"],
  mark_quote: ["owner", "manager", "sales", "office"],
  reopen_quote: ["owner", "manager", "sales", "office"],
  log_job: ["owner", "manager", "sales", "office"],
  finish_job: ["owner", "manager", "office", "warehouse"],
  reopen_job: ["owner", "manager", "office", "warehouse"],
  heard_from: ["owner", "manager", "sales", "office"],
  dispute_bill: ["owner", "manager", "office"],
  fix_invoice: ["owner", "manager", "office"],
  mark_fixed: ["owner", "manager", "office"],
  mark_order: ["owner", "manager", "office", "warehouse"],
};
const whoMay = (name) => WHO[name] ?? WHO.default;
const orList = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}` : xs[0]);
export const mayTake = (role, name) => whoMay(name).includes(role);
/** Who may take an action, in words: "the owner or manager". */
export const whoSaid = (name) => `the ${orList(whoMay(name))}`;

/** The actions that can be taken on a kind of thing. */
export const actionsOf = (kind) => SHARED.actionsOf(kind);

// ── the business's own kinds ──
/**
 * The kinds of thing a business has that no other does: a machine, a mold, a work center, a truck route. Palantir's
 * Ontology is defined for each customer ("object types" a builder adds, Palantir docs, Ontology, "Object types"); the
 * kinds above are what every manufacturer, wholesaler and maker shares, and these are the rest, defined for
 * one business by its engineer and kept in its setup (setup.kinds: { [id]: spec }). Each is filled by what is entered
 * in Hubris (setup.entered[id]), and links to the shared kinds or to another of its own by a property whose value
 * names that thing. A spec:
 *   { name, plural?, means, key, title?, properties: { [p]: { type, unit?, means, choices? } },
 *     links?: [{ by, to, says?, back? }] }
 * key: the property that names each one (unique); title: the one shown (key when none); by: a property of this kind
 * whose value names a thing of the kind to (a customer, a supplier, an item, or another own kind, by its key).
 */
export const MAX_OWN_KINDS = 40;
export const MAX_OWN_PROPERTIES = 40;
export const MAX_OWN_LINKS = 10;
const OWN_TYPES = [T, N, D, Y];
const ID = /^[a-z][a-z0-9_]{0,39}$/;
/** A kind's id from its name: "Work center" -> "work_center". */
export const kindId = (name) => fold(name).replace(/ß/g, "ss").replace(/ø/g, "o").replace(/æ/g, "ae").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "k_$1").slice(0, 40);
/** The shared kinds an own kind may link to by a value that names one: what a sheet of the owner's writes by name. */
const NAMED_BY = { customer: "account", supplier: "supplier", item: "item" };
/** What an entered row carries of its own (who entered it, when, and the sheet's line), so no property may take the name. */
const ROW_KEEPS = ["day", "by", "line", "sheet"];
/** A name every object already answers to ("constructor"), so nothing of the business's own may take it. */
const TAKEN = (id) => id in {};
const words = (s, max) => (["string", "number"].includes(typeof s) ? tidy(String(s), max) : "");
const has = (o, k) => typeof k === "string" && Object.hasOwn(o ?? {}, k);

/**
 * A spec for one of the business's own kinds, checked: { kind: { id, spec } } (the spec tidied, as it is kept) or
 * { say }. known: the own kinds already defined (setup.kinds), which its links may name; redefining one of them keeps
 * its id and replaces it.
 */
/**
 * What a kind of theirs is kept under. A shop's own sheet of jobs is its Jobs, though Hubris can log a job too: theirs takes the name, and the one kept here
 * for what is logged in Hubris is called that (logged below).
 */
export const ownId = (name) => { const id = kindId(name); return has(THINGS, id) && THINGS[id].entered ? `own_${id}` : id; };
/** The shared kinds beside a business's own: one that is only ever filled in here gives its name up to theirs. */
function beside(own) {
  const said = (d) => [fold(d.name), fold(d.plural)], out = { ...THINGS };
  for (const [id, d] of Object.entries(THINGS)) if (d.entered && Object.values(own).some((o) => said(o).some((w) => said(d).includes(w)))) out[id] = { ...d, name: `${d.name} logged here`, plural: `${d.plural} logged here`, gave: true };
  return { ...out, ...own };
}

export function checkKind(given, known = {}) {
  const g = given && typeof given === "object" ? given : {};
  const name = words(g.name, 40);
  if (!name) return { say: "A kind needs a name, such as Machine." };
  const id = ownId(words(g.id, 80) || name);
  if (TAKEN(id)) return { say: `Hubris keeps the word "${name}" for itself. Say it another way, such as ${name} crew.` };
  if (!ID.test(id)) return { say: `"${name}" can't be a kind's name: use letters and numbers.` };
  if (has(THINGS, id)) return { say: `${THINGS[id].plural} are already on every map, so there's no need to add them.` };
  if (has(INTERFACES, id)) return { say: `"${name}" is a word Hubris already uses. Say which ${name.toLowerCase()}, such as Production ${name.toLowerCase()}.` };
  const others = Object.keys(known ?? {}).filter((k) => k !== id);
  if (others.length >= MAX_OWN_KINDS) return { say: `A business has at most ${MAX_OWN_KINDS} kinds of its own.` };
  const means = words(g.means, 300);
  if (!means) return { say: `Say what ${article(name.toLowerCase())} is, in the owner's words.` };
  // the order they were set up in is kept beside them, since the database keeps an object's names in an order of its own
  const place = (p) => { const i = Array.isArray(g.order) ? g.order.indexOf(p) : -1; return i < 0 ? Infinity : i; };
  const given_p = g.properties && typeof g.properties === "object" ? Object.entries(g.properties).sort(([a], [b]) => (place(a) === place(b) ? 0 : place(a) - place(b))) : [];
  if (!given_p.length) return { say: `${cap(article(name.toLowerCase()))} needs at least one property: the one that names it.` };
  if (given_p.length > MAX_OWN_PROPERTIES) return { say: `A kind has at most ${MAX_OWN_PROPERTIES} properties.` };
  const properties = {};
  for (const [raw, f] of given_p) {
    const p = kindId(raw);
    if (TAKEN(p)) return { say: `Hubris keeps the word "${p}" for itself. Call it something fuller, such as ${id}_${p}.` };
    if (!ID.test(p)) return { say: `"${tidy(String(raw), 40)}" can't be a property's name: use letters and numbers.` };
    if (ROW_KEEPS.includes(p)) return { say: `Call "${p}" something fuller, such as ${id}_${p}: Hubris keeps its own ${p} on everything entered.` };
    if (has(properties, p)) return { say: `Two properties are both called ${p}.` };
    const type = f?.type ?? T;
    if (!OWN_TYPES.includes(type)) return { say: `${p} is one of ${OWN_TYPES.join(", ")}, not ${words(type, 20) || "that"}.` };
    const pm = words(f?.means, 200);
    if (!pm) return { say: `Say what ${p} means.` };
    const choices = type === T && Array.isArray(f?.choices) ? f.choices.map((c) => words(c, 40)).filter((c, i, all) => c && all.findIndex((d) => d && fold(d) === fold(c)) === i).slice(0, 20) : null;
    properties[p] = { type, ...(words(f?.unit, 20) ? { unit: words(f.unit, 20) } : {}), means: pm, ...(choices?.length ? { choices } : {}) };
  }
  const key = kindId(words(g.key, 80) || Object.keys(properties)[0]);
  if (!has(properties, key)) return { say: `key names one of its properties (${Object.keys(properties).join(", ")}).` };
  if (properties[key].type !== T) return { say: `${key} names each ${name.toLowerCase()}, so it is text.` };
  const title = g.title == null ? key : kindId(words(g.title, 80));
  if (!has(properties, title)) return { say: `title names one of its properties (${Object.keys(properties).join(", ")}).` };
  const links = [];
  if (Array.isArray(g.links) && g.links.length > MAX_OWN_LINKS) return { say: `A kind links to at most ${MAX_OWN_LINKS} others. Keep the rest as words.` };
  for (const l of Array.isArray(g.links) ? g.links : []) {
    const by = kindId(words(l?.by, 80)), to = kindId(words(l?.to, 80));
    if (!has(properties, by) || properties[by].type !== T) return { say: `A link is made by a text property of ${name.toLowerCase()} whose value names the thing: by is one of ${Object.keys(properties).filter((p) => properties[p].type === T).join(", ")}.` };
    // a link is walked both ways by which kind it starts from, so one that starts and ends at the same kind can't be read back
    if (to === id) return { say: `${cap(article(name.toLowerCase()))} can't link to another ${name.toLowerCase()} yet. Keep the name in a text property without a link.` };
    const own = others.includes(to);
    if (!has(NAMED_BY, to) && !own) return { say: `${cap(article(name.toLowerCase()))} links to a customer, a supplier, an item or another of the business's own kinds${others.length ? ` (${others.join(", ")})` : ""}; not ${words(l?.to, 40)}.` };
    if (links.some((x) => x.by === by)) return { say: `${by} makes one link.` };
    links.push({ by, to, says: words(l?.says, 40) || "is for", back: words(l?.back, 40) || "has" });
  }
  const plural = words(g.plural, 40) || `${name}s`;
  return { kind: { id, spec: { name, plural, means, key, title, properties, order: Object.keys(properties), ...(links.length ? { links } : {}) } } };
}

const inWords = (p) => spelled(p);
/** The things of an own kind taken out by hand (setup.taken_out: { [kind]: [{ row, at }] }), kept whole so each can go back. */
export const takenOut = (setup, id) => (has(setup?.taken_out, id) && Array.isArray(setup.taken_out[id]) ? setup.taken_out[id].filter((o) => o?.row && typeof o.row === "object") : []);
/** Why a name is refused while a thing taken out still has it: what names it would be mixed up between the two. */
export const wasTakenOut = (def, name) => `${article(def.name.toLowerCase()).replace(/^a/, "A")} called ${name} was taken out and is still kept. Put it back at the foot of ${def.plural}, or choose another name.`;
/** Every row an own kind holds, those taken out included: a change to the kind has to hold for both. */
export const heldRows = (setup, id) => [...(Array.isArray(setup?.entered?.[id]) ? setup.entered[id] : []), ...takenOut(setup, id).map((o) => o.row)];

/**
 * A kind added to a business's setup, or one of its own changed: { setup, kind: id } or { say }. Pure: the caller keeps
 * it. Once things of a kind are entered, the property that names each one stays, since that is how each is found.
 */
export function defineKind(setup, given) {
  const c = checkKind(given, setup?.kinds);
  if (c.say) return c;
  const { id, spec } = c.kind, was = setup?.kinds?.[id];
  if (was && was.key !== spec.key && heldRows(setup, id).length) return { say: `Each ${was.name.toLowerCase()} entered is found by its ${was.key}, so that stays what names it.` };
  const IN_WORDS = { [T]: "words", [N]: "numbers", [D]: "days", [Y]: "yes or no" };
  // a value entered as words is not a number or a day, so a property that holds some keeps its type; one taken off the
  // kind and added again finds the values it held, so it is held to them too
  const rows = heldRows(setup, id), isOf = { [N]: (v) => typeof v === "number", [Y]: (v) => typeof v === "boolean", [D]: isDay, [T]: (v) => typeof v === "string" };
  for (const [p, f] of Object.entries(spec.properties)) {
    const old = has(was?.properties, p) ? was.properties[p].type : null, held = old === f.type ? [] : rows.map((r) => r?.[p]).filter((v) => v != null && v !== "");
    // turned into days or numbers already (lib/own_kind.js), they are what it now says
    if (old && !held.every(isOf[f.type])) return { say: `${cap(inWords(p))} is already filled in with ${IN_WORDS[old]}, so it can't become ${IN_WORDS[f.type]}. Add another with a new name instead.` };
    if (!held.every(isOf[f.type])) return { say: `What ${inWords(p)} held before is still kept, and it doesn't read as ${IN_WORDS[f.type]}. Call this one something else.` };
  }
  return { setup: { ...(setup ?? {}), kinds: { ...(setup?.kinds ?? {}), [id]: spec } }, kind: id };
}

/**
 * The business's own kinds as the map reads them: { kinds: { [id]: def }, links: { [name]: link } }, each def in the
 * shape of THINGS (filled by what is entered) and each link in the shape of LINKS. A spec that no longer checks (one
 * kept before a rule changed) is left off the map rather than breaking it.
 */
export function ownKindsOf(setup) {
  const given = setup?.kinds && typeof setup.kinds === "object" ? Object.entries(setup.kinds).slice(0, MAX_OWN_KINDS) : [];
  const ok = {};
  for (const [id, spec] of given) { const c = checkKind({ ...spec, id }, Object.fromEntries(given)); if (c.kind && c.kind.id === id) ok[id] = c.kind.spec; }
  const kinds = {}, links = {};
  for (const [id, s] of Object.entries(ok)) {
    kinds[id] = {
      name: s.name, plural: s.plural, means: s.means, from: "entered", entered: true, own: true,
      fields: Object.fromEntries(Object.entries(s.properties).map(([p, f]) => [p, F(f.type, f.unit ?? null, f.means)])),
      required: [s.key], keyProp: s.key, titleProp: s.title, ...(Object.values(s.properties).some((f) => f.choices) ? { choices: Object.fromEntries(Object.entries(s.properties).filter(([, f]) => f.choices).map(([p, f]) => [p, f.choices])) } : {}),
      key: (r) => fold(r[s.key]), title: (r) => String(r[s.title] ?? r[s.key]),
    };
    for (const l of s.links ?? []) {
      if (!NAMED_BY[l.to] && !ok[l.to]) continue;
      links[`${id}__${l.by}`] = {
        from: id, to: l.to, says: l.says, back: l.back, many: "one", back_many: "many", own: true,
        a: (r, ont) => (r[l.by] == null ? null : l.to === "item" ? ont.itemByName(r[l.by]) ?? fold(r[l.by]) : NAMED_BY[l.to] ? ont.same(l.to, r[l.by]) : fold(r[l.by])),
        b: (r) => r._key,
      };
    }
  }
  return { kinds, links };
}

// ── a day as a person writes one ──
/** A day written in figures, which can be read two ways: 3/4/26. */
export const SL = /^(\d\d?)[/-](\d\d?)([/-]\d.*)$/;
/** Whether a column writes its dates day first: "d", "m", "both" (the sheet disagrees with itself), or null where nothing says. */
export function dayFirst(cells) {
  let d = false, m = false;
  for (const c of cells) { const x = c.match(SL); if (x) { if (+x[1] > 12) d = true; if (+x[2] > 12) m = true; } }
  return d && m ? "both" : d ? "d" : m ? "m" : null;
}
const AFTER_DAY = /^\s*(?:(?:[a-z]{3,9}\.?,?\s+)?(?:\d{4}[/.-]\d\d?[/.-]\d\d?|\d\d?[/.-](?:\d\d?|[a-z]{3,9})[/.-]\d{2,4}|[a-z]{3,9}\.?\s+\d\d?(?:st|nd|rd|th)?,?\s+\d{4}|\d\d?(?:st|nd|rd|th)?\s+[a-z]{3,9}\.?,?\s+\d{4}))(?![\d/])(?!\s*$)(?!T?\s*\d\d?:\d\d)/i;
/** A date as a sheet writes it, as YYYY-MM-DD, or null. */
export function dayIn(given, way) {
  // words after the day ("12/20/26 new bearings") are not part of it, and would be lost: only a time of day may follow
  if (AFTER_DAY.test(given)) return null;
  const s = given.match(SL);
  // a year of two digits is read as Excel reads it: 30 to 99 is the last century
  const v = (s && way === "d" ? `${s[2]}/${s[1]}${s[3]}` : given).replace(/^(\d\d?[/-](?:\d\d?|[a-z]{3,9})[/-])([3-9]\d)$/i, "$119$2");
  // parseDate reads bank and invoice dates, none before 1990; a press can be older, so its year is read a century on
  const old = v.match(/(?<!\d)19[0-8]\d(?!\d)/), late = old && parseDate(v.replace(old[0], String(+old[0] + 100)));
  return late ? `${+late.slice(0, 4) - 100}${late.slice(4)}` : parseDate(v);
}
/** The first date that could be read either way round, where nothing beside it says which, or null. */
export const eitherWay = (cells) => (dayFirst(cells) == null ? cells.find((c) => { const x = c.match(SL); return x && +x[1] <= 12 && +x[2] <= 12 && +x[1] !== +x[2] && dayIn(c, null); }) ?? null : null);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const daySaid = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
/** One day typed in a form, with nothing beside it to say which way round it is: { v }, or { say } where it can't be read or could be two days. */
function readDay(called, given) {
  // a browser's day box gives a year typed as 26 as 0026: read as a sheet's two digits are
  const y = typeof given === "string" && isDay(given) ? given.match(/^00(\d\d)(-.*)$/) : null;
  if (y) return { v: `${+y[1] < 30 ? 20 : 19}${y[1]}${y[2]}` };
  if (isDay(given)) return { v: given };
  const s = tidy(String(given), 60), day = dayIn(s, dayFirst([s]));
  if (!day) return { say: `${called} is a day, such as Dec 2, 2026${s ? `. "${s}" can't be read as one` : ""}.` };
  if (!eitherWay([s])) return { v: day };
  const [a, b] = [day, dayIn(s, "d")].map(daySaid);
  return { say: `${called}: ${s} could be ${a} or ${b}. Write the month as a word, such as ${a}.` };
}

/** One value for a property of an own kind, of its type and one of its choices: { v } or { say }, in the property's own words. */
function readValue(def, p, given) {
  const f = def.fields[p], called = spelled(p);
  let v = given;
  if (f.type === N && typeof v === "string" && /\d,(?!\d{3}(?!\d))/.test(v)) return { say: `${called} is a number: write a comma only between thousands, and a point before cents.` };
  if (f.type === N && typeof v === "string" && !/^-?\$?\s*-?(\d+|\d{1,3}([, ]\d{3})+)?(\.\d+)?$/.test(v.trim())) return { say: `${called} is a number.` };
  if (f.type === N) { v = typeof v === "string" ? Number(v.replace(/[$,\s]/g, "") || NaN) : v; if (typeof v !== "number" || !Number.isFinite(v)) return { say: `${called} is a number.` }; }
  else if (f.type === D) return readDay(called, v);
  else if (f.type === Y) {
    const w = fold(v);
    if (!["yes", "y", "true", "no", "n", "false"].includes(w)) return { say: `${called} is yes or no.` };
    v = w.startsWith("y") || w === "true";
  } else {
    v = tidy(String(v), 300);
    const choices = def.choices?.[p];
    if (choices) { v = choices.find((c) => fold(c) === fold(v)); if (!v) return { say: `${called} is one of ${choices.join(", ")}. To put "${tidy(String(given), 40)}" on that list, open ${def.plural} and choose Change what you keep.` }; }
  }
  return { v };
}
/** A value that names a linked thing, as the business's own name for it: { v } or { say }. */
function namesOne(kind, p, v, ont) {
  const l = ont.links[`${kind}__${p}`];
  if (!l) return { v };
  const there = l.to === "item" ? ont.get("item", ont.itemByName(v)) : ont.get(l.to, v);
  if (!there) return { say: `No ${ont.kinds[l.to].name.toLowerCase()} "${v}" in your business.` };
  return { v: l.to === "item" ? there.item : there[ont.kinds[l.to].keyProp] ?? there._title };
}

/** One value for a property of an own kind: of its type, one of its choices, and naming a real thing where it links to one. { v } or { say }. */
export function ownValue(kind, p, given, ont) {
  const r = readValue(ont.kinds[kind], p, given);
  return r.say ? r : namesOne(kind, p, r.v, ont);
}

/**
 * One thing of an own kind, as entered, checked against its kind: { entry: { kind, row } } for setup.entered[kind], or
 * { say }. A value that names a linked thing must name one of the business's own; a key already taken is refused.
 */
export function checkEntry(kind, given, ont, { day = null } = {}) {
  const def = has(ont.kinds, kind) ? ont.kinds[kind] : null;
  if (!def?.own) return { say: def ? `${def.plural} come from your files or their own forms.` : `There is no kind "${tidy(String(kind), 40)}" in your business.` };
  const g = given && typeof given === "object" ? given : {};
  const unknown = Object.keys(g).filter((k) => !has(def.fields, k));
  if (unknown.length) return { say: `${cap(article(def.name.toLowerCase()))} has ${Object.keys(def.fields).map(inWords).join(", ")}; not ${unknown.map(inWords).join(", ")}.` };
  const row = {};
  for (const [p, f] of Object.entries(def.fields)) {
    if (g[p] == null || String(g[p]).trim() === "") { if (def.required.includes(p)) return { say: `${cap(article(def.name.toLowerCase()))} needs ${inWords(p)}${f.means === `its ${inWords(p)}` ? "" : `: ${f.means}`}.` }; continue; }
    const r = ownValue(kind, p, g[p], ont);
    if (r.say) return r;
    row[p] = r.v;
  }
  if (ont.get(kind, row[def.keyProp])) return { say: `There is already ${article(def.name.toLowerCase())} "${row[def.keyProp]}".` };
  if (!roomOf(ont)) return { say: `You have ${MAX_OWN_THINGS.toLocaleString("en-US")} things of your own kept already. Write to us to keep more.` };
  return { entry: { kind, row: { ...row, day, by: "action" } } };
}

/**
 * The shape of a map: its kinds and links and how to read them. SHARED is every business's; mapShape(setup) is one
 * business's, its own kinds beside the shared, without reading a file; ontologyOf's answer carries the same six.
 */
const shapeOf = (kinds, links) => ({
  kinds, links,
  propertiesOf: (kind) => kinds[kind].fields ?? fieldsOf(kinds[kind].table),
  linksOf: (kind) => linksIn(links, kind),
  /** What may be set on a thing by hand: anything but the name of an own thing, what a shared kind's files cannot say, or what was logged here. */
  editable: (kind) => (kinds[kind].own ? Object.keys(kinds[kind].fields).filter((p) => p !== kinds[kind].keyProp) : EDITABLE[kind] ?? LOGGED[kind] ?? []),
  actionsOf: (kind) => Object.entries(ACTIONS).filter(([, a]) => (a.on === "*" || a.on === kind) && (!a.edits || kinds[kind].own || EDITABLE[kind] || LOGGED[kind])).map(([name, a]) => ({ action: name, means: a.means, writes: a.writes })),
});
export const SHARED = shapeOf(THINGS, LINKS);
export const mapShape = (setup) => { const own = ownKindsOf(setup); return Object.keys(own.kinds).length ? shapeOf(beside(own.kinds), { ...LINKS, ...own.links }) : SHARED; };

// ── one business's map ──
/**
 * One business's ontology, from its files and what it entered in Hubris (inputs.setup.entered: { [kind]: [row] }).
 * Every kind's rows are worked out once, on first use, with the key and title of each.
 */
export const ontologyOf = (given, asOf = asOfOf(given)) => mapped(given, asOf);
/** One request asks for the same map many times, and nothing changes one once made, so it is made once (a few days' at most: readings as of a day read one file as of many). */
const mapped = onceFor((given, asOf) => {
  // before the tables: the owner's own joins (setup.aliases) applied to every row, then the pipeline's, bill lines with
  // no code joined to their item, so what is offered next is read with every yes so far (lib/resolve.js)
  const theirs = joinedRows(given);
  const resolved = given?.setup?.resolve === false ? { inputs: theirs, joined: [], proposals: [] } : resolveInputs(theirs ?? {});
  const inputs = resolved.inputs;
  const t = tablesOf(inputs, asOf);
  const entered = inputs?.setup?.entered ?? {};
  // the shared kinds and links, and the business's own beside them
  const shape = mapShape(inputs?.setup), KINDS = shape.kinds, ALL = shape.links;
  // what was entered is cut only for a day before the files' last (a reading as of a day), as the files are
  const cut = asOf && asOf < asOfOf(inputs) ? asOf : null;
  // the day it is for what is entered by hand: the real one where the server gave it (lib/local_time.js withDay), and
  // never a day after the one asked about
  const day = cut ?? inputs?.today ?? asOf;
  const memo = new Map(), index = new Map(), keyed = new Map();
  const edits = editsOf(inputs?.setup?.edits, cut);
  // a name their files hold, or one the owner set on something by hand: theirs, whoever wrote it in a field
  let held = null;
  const nameHeld = (v) => {
    if (!held) {
      held = new Set();
      for (const k of ["rows", "bills", "pos", "sheet"]) for (const r of Array.isArray(inputs?.[k]) ? inputs[k] : []) for (const n of ["who", "what", "code", "supplier", "kind", "category", "maker"]) if (typeof r?.[n] === "string") held.add(fold(r[n]));
      for (const e of Array.isArray(inputs?.setup?.edits) ? inputs.setup.edits : []) if (typeof e?.value === "string" && !aiFields(e).length) held.add(fold(e.value));
    }
    return held.has(fold(v));
  };
  let names = null, numbers = null, offers = null, pairs = null, doubts = null;
  // the crosswalk: each kind's other spellings, folded, to the name the files use (the pipeline's join, docs/build/ONTOLOGY.md)
  const aliases = Object.fromEntries(Object.entries(inputs?.setup?.aliases ?? {}).filter(([k, m]) => THINGS[k] && m && typeof m === "object")
    .map(([k, m]) => [k, new Map([...joins(m)].map(([from, to]) => [from, fold(to)]))]));

  /** back: what a sum of an order's or an order line's dollars takes in beside them, the credit notes and the lines returned (lib/orders.js). */
  const things = (kind, back = false) => {
    const def = KINDS[kind], kept = back ? `${kind} back` : kind;
    if (!def) throw new Error(`no kind of thing "${kind}"`);
    if (!memo.has(kept)) {
      const raw = back ? (def.table ? t.back(def.table) : []) : def.table ? t.rows(def.table) : def.entered ? enteredRows(kind, def, entered[kind], cut, def.own ? MAX_OWN_THINGS : maxEntered(kind), nameHeld) : def.rows(t);
      const mine = edits.get(kind);
      // the groups the owner kept, where the files give none; what they set by hand on one thing stands over its group
      const fills = Object.hasOwn(SORTED, kind) ? SORTED[kind].property : null, group = fills ? keptGroup(kind, inputs?.setup, raw.map(def.title)) : null;
      // a file can be a hundred thousand things: each is named with the same three descriptions, one at a time, the quickest way to
      const named = { kind: { value: kind }, key: { value: null }, title: { value: null } };
      memo.set(kept, raw.map((r) => {
        const x = { ...r };
        Object.defineProperty(x, "_kind", named.kind);
        named.key.value = def.key(r); Object.defineProperty(x, "_key", named.key);
        named.title.value = def.title(r); Object.defineProperty(x, "_title", named.title);
        if (group && !x[fills]) x[fills] = group(x._title);
        const e = mine?.get(x._key);
        if (r._wrote) { delete x._wrote; Object.defineProperty(x, "_wrote", { value: r._wrote, configurable: true }); }
        if (r._ai) { delete x._ai; Object.defineProperty(x, "_ai", { value: r._ai, configurable: true }); }
        if (e) {
          Object.assign(x, e.values); Object.defineProperty(x, "_edited", { value: e.days });
          const by = Object.keys(e.ai).filter((p) => e.ai[p]);
          if (by.length || r._ai) { Object.defineProperty(x, "_ai", { value: [...(r._ai ?? []).filter((p) => !(p in e.ai)), ...by], configurable: true }); for (const p of by) if (typeof x[p] === "string" && !nameHeld(x[p])) x[p] = aiText(x[p]); }
        }
        return Object.hasOwn(OFF, kind) ? offValues(x, kind) : x;
      }));
      // quiet on their invoices, and an order of theirs still open on the shop's own sheet: nobody has gone quiet
      if (kind === "customer" && !back) for (const x of memo.get(kept)) if (x.stands === STANDS.late || x.stands === STANDS.stopped) {
        const open = stillOpen(ont).of(x._key, null, x.last_order);
        if (open) { Object.assign(x, { stands: ON_ORDER, days_past_usual: null, gap_this_long_pct: null }); Object.defineProperty(x, "_open", { value: open }); }
      }
    }
    return memo.get(kept);
  };
  /** A kind's rows, to be counted and linked and not shown: the file's own lines are not each made a thing for it. */
  const rowsOf = (kind) => { const def = KINDS[kind]; return memo.get(kind) ?? (def.table && !Object.hasOwn(EDITABLE, kind) ? t.rows(def.table) : things(kind)); };
  /** How many pairs each link matches, as linked() would find them one thing at a time. */
  const pairsOf = () => Object.fromEntries(Object.entries(ALL).map(([link, l]) => {
    const from = rowsOf(l.from), to = rowsOf(l.to), many = new Map();
    if (!from.length || !to.length) return [link, 0];
    for (const r of to) { const v = l.b(r, ont); if (v != null && v !== "") many.set(v, (many.get(v) ?? 0) + 1); }
    let n = 0;
    if (many.size) for (const r of from) { const v = l.a(r, ont); if (v != null && v !== "") n += many.get(v) ?? 0; }
    return [link, n];
  }));
  let beside = null;
  const besideBy = (key) => { beside ??= new Map(things("order", true).map((r) => [r._key, r])); return beside.get(key) ?? beside.get(fold(key)) ?? null; };
  const ont = {
    asOf, day, dueTo: t.dueTo, files: t.files, things: (kind) => things(kind),
    /** What a sum over a kind takes in beside its things: the credit notes under orders, every line under order lines that is not something bought. */
    back: (kind) => things(kind, true),
    /** While a file that may hold newer invoices waits on their answer: the day the invoices reach, in a sentence (lib/waiting.js). Else "". */
    waits: reachSaid(given),
    /** The same of supplier bills, wherever what they buy is said. */
    waitsBills: billsSaid(given),
    /** The rows everything here is read from, the owner's joins and the pipeline's applied. The whole business's: never shown to a seat as it is. */
    read: inputs, given,
    /** The day a kind's days are counted from: the real day for what is entered by hand, the files' last for what they hold. */
    dayOf: (kind) => (KINDS[kind]?.entered && !KINDS[kind].table ? day : asOf),
    // the map's shape: kinds, links, propertiesOf, linksOf, editable, actionsOf, the business's own included
    ...shape,
    /** What the pipeline joined by itself, and what it offers the owner to join: [{ kind, from, to, why }]. */
    joined: resolved.joined,
    // each offered once, worked out when asked for; the ones the owner refused are already out (lib/resolve.js)
    get proposals() { return (offers ??= [...new Map(resolved.proposals.filter((p) => !aliases[p.kind]?.has(fold(p.from))).map((p) => [apartKey(p), p])).values()]); },
    /** The names on their invoices nobody has said for sure, and whose figures rest on them (lib/line_names.js). */
    get doubts() { return (doubts ??= doubtsIn(papersOf(inputs?.rows, asOf), (who) => ont.same("customer", who))); },
    /** A name as the one name its kind knows it by: the crosswalk's, or the name itself, folded. */
    same(kind, name) { const f = fold(name); return (kind && aliases[kind]?.get(f)) ?? f; },
    /** One thing by its key (any spelling the crosswalk knows), or null. */
    get(kind, key) {
      if (!keyed.has(kind)) keyed.set(kind, new Map(things(kind).map((r) => [r._key, r])));
      const m = keyed.get(kind);
      // a credit, or a bill for a fee alone, is no order, and has a page of its own all the same
      return m.get(key) ?? m.get(fold(key)) ?? (kind === "order" ? ont.orderByNumber(key) ?? besideBy(key) : null) ?? m.get(ont.same(kind, key)) ?? (kind === "item" && ont.itemByName(key) ? m.get(ont.itemByName(key)) : null) ?? null;
    },
    /** An order by its number alone, where one customer has it; null where two do, since either would be a guess. */
    orderByNumber(number) {
      if (!numbers) { numbers = new Map(); for (const r of things("order")) { const f = fold(r.order); numbers.set(f, numbers.has(f) ? null : r); } }
      return numbers.get(fold(number)) ?? null;
    },
    /** The item key a name of an item resolves to: exactly its name, or its code. */
    itemByName(name) {
      names ??= new Map(things("item").flatMap((r) => [[fold(r.item), r._key], ...(r.code ? [[fold(r.code), r._key]] : [])]));
      if (!names.described) { names.described = true; for (const r of things("item")) if (r._desc && !names.has(fold(r._desc))) names.set(fold(r._desc), r._key); }
      const f = fold(name);
      return names.get(f) ?? names.get(aliases.item?.get(f)) ?? null;
    },
    /**
     * The things a link reaches from one thing (a row of the link's from kind, or of its to kind read backwards). back:
     * with what came back beside them, for a sum of dollars or units; a count, a day or a price reads without it.
     */
    linked(row, linkName, { back: withBack = false } = {}) {
      const l = ALL[linkName];
      if (!l) throw new Error(`no link "${linkName}"`);
      const back = row._kind === l.to && row._kind !== l.from;
      if (!back && row._kind !== l.from) throw new Error(`"${linkName}" does not reach a ${row._kind}`);
      const [there, mine, theirs] = back ? [l.from, l.b, l.a] : [l.to, l.a, l.b];
      const k = `${linkName}:${back ? "b" : "a"}${withBack ? ":back" : ""}`;
      if (!index.has(k)) {
        const m = new Map();
        for (const r of withBack ? [...things(there), ...things(there, true)] : things(there)) { const v = theirs(r, ont); if (v == null || v === "") continue; (m.get(v) ?? m.set(v, []).get(v)).push(r); }
        index.set(k, m);
      }
      const v = mine(row, ont);
      return v == null || v === "" ? [] : index.get(k).get(v) ?? [];
    },
    /**
     * Walk from things of one kind along links: start { kind, keys? } (every thing of the kind when no keys), path
     * [link names]. The things reached at the end, each once, in the order first reached. opts: as linked's.
     */
    walk(start, path = [], opts) {
      let here = start.keys ? start.keys.map((k) => ont.get(start.kind, k)).filter(Boolean) : things(start.kind);
      for (const name of path) {
        const seen = new Set(), next = [];
        for (const r of here) for (const x of ont.linked(r, name, opts)) if (!seen.has(x._key)) { seen.add(x._key); next.push(x); }
        here = next;
      }
      return here;
    },
    /**
     * Lineage: the lines of the owner's own file a thing rests on, as the file reads them, so any number on any screen
     * can be traced to where it came from. { file, lines: [{ line, file (a newer one's), date, who, what, qty, unit_usd, amount_usd }] }, or
     * { file: "entered in Hubris", day, sheet, lines: [{ line }] } for a thing the owner entered (lines where it was read
     * from a sheet of theirs).
     */
    source(thing, { max = 12 } = {}) {
      const cite = thing?._cite ?? {};
      if (cite.file === ENTERED) return { file: cite.sheet ?? ENTERED, day: cite.day ?? null, sheet: cite.sheet ?? null, lines: (cite.lines ?? []).map((line) => ({ line })) };
      const which = Object.entries(t.files).find(([, name]) => name === cite.file)?.[0];
      const from = { invoices: inputs?.rows, bills: inputs?.bills, pos: t.pos, sheet: inputs?.sheet }[which] ?? [];
      const want = new Set((cite.lines ?? []).slice(-max));
      // read off a paper alone, there is no file to look the kind up by: its line is on the paper's own number (lib/paper_rows.js)
      const behind = (cite.file ? from : [inputs?.rows, inputs?.bills, t.pos].flatMap((rows) => (rows ?? []).filter((r) => r.paper))).filter((r) => want.has(r.line));
      const own = (r) => r.from?.file ?? firstFile(cite.file), nameIs = (r) => r.paper ?? (r.src ? nameOf(r.src) : own(r));
      // once any of them came from a connection or off a paper, each says its own file, table or paper
      const brought = from.some((r) => r.src) || behind.some((r) => r.paper), places = new Set(behind.map(nameIs));
      const lines = behind.map((r) => ({
        // a line read off a paper names the paper and its line there; a line a connection brought (lib/live.js) its own file
        // or table, and its line or key there; one a newer file added that file and its place in it (lib/file_history.js)
        line: r.src ? srcSaid(r.src) : r.paper ? `${r.paper}, line ${r.at}` : brought ? `${own(r)}, line ${r.from?.line ?? r.line}` : r.from?.line ?? r.line, ...(r.from && !brought ? { file: r.from.file } : {}), date: r.when ?? r.ordered ?? r.counted ?? null, who: r.who ?? r.supplier ?? null, what: r.what ?? r.code ?? null,
        qty: r.qty ?? null, unit_usd: usdEach(r), amount_usd: r.cents != null ? r.cents / 100 : null,
      }));
      const out = { file: !brought || !places.size ? cite.file ?? null : places.size === 1 ? [...places][0] : "more than one file", lines, of: cite.of ?? (cite.lines ?? []).length };
      // the name the rows are held under, for lib/access.js to tell a sales file from the rest; no screen or answer carries it
      return Object.defineProperty(out, "held", { value: cite.file ?? null });
    },
    /** Each kind of thing with its count and state, each link with how many pairs it matches, and the actions. */
    describe() {
      const kinds = Object.entries(KINDS).map(([kind, def]) => {
        const n = rowsOf(kind).length, none = def.table && TABLES[def.table].none && t.rows("invoice_lines").length;
        return {
          kind, name: def.name, plural: def.plural, means: def.means, count: n, ...(def.own ? { own: true } : {}),
          // nothing has come back: the file that would say so is here
          state: n || none ? (def.entered && !Object.hasOwn(inputs?.setup?.pile ?? {}, kind) ? "entered" : "live") : def.entered ? "ready" : "waiting",
          ...(n || none ? {} : { needs: NEEDS[def.from] }),
          properties: Object.entries(ont.propertiesOf(kind)).map(([p, f]) => ({ property: p, type: f.type, ...(f.unit ? { unit: f.unit } : {}), means: f.means })),
          links: ont.linksOf(kind).map((l) => `${l.says} ${l.many === "many" ? KINDS[l.to].plural.toLowerCase() : article(KINDS[l.to].name.toLowerCase())}`),
          actions: ont.actionsOf(kind).map((a) => a.action),
        };
      });
      pairs ??= pairsOf();
      const links = Object.entries(ALL).map(([link, l]) => ({ link, from: l.from, to: l.to, ...(l.own ? { own: true } : {}), says: `${KINDS[l.from].name} ${l.says} ${KINDS[l.to].name.toLowerCase()}`, pairs: pairs[link] }));
      return { as_of: asOf, kinds, links };
    },
  };
  return ont;
}, 3);

const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
/** The sound a word starts with, not its letter: a unit, a used press, an hour, an x-ray. */
const AN = /^([aeiou]|h(our|eir|onou?r|onest)|x-?ray|hvac|mri)/i, A_VOWEL = /^(uni(?!n|mp)|union|us[aeu]|util|eu|one\b|once\b|u-)/i;
export const article = (n) => `${AN.test(n) && !A_VOWEL.test(n) ? "an" : "a"} ${n}`;
/** What a button that adds one says: "Add a pump", and "Add a line" on a list whose name is no name of one of them ("On order", "Bids out"). */
export const addOne = (one, many = "") => (fold(one) === fold(many) ? "a line" : article(one.toLowerCase()));
/** The owner's edits, the last for each thing and property, as { kind: Map(key -> { values, days }) }; any after the cut left out. */
function editsOf(list, cut) {
  const out = new Map();
  for (const e of Array.isArray(list) ? list.slice(-MAX_EDITS) : []) {
    if (!e || !(EDITABLE[e.kind]?.includes(e.property) || LAID[e.kind]?.includes(e.property)) || e.key == null) continue;
    if (cut && e.day && e.day > cut) continue;
    const byKey = out.get(e.kind) ?? out.set(e.kind, new Map()).get(e.kind);
    const x = byKey.get(fold(e.key)) ?? byKey.set(fold(e.key), { values: {}, days: {}, ai: {} }).get(fold(e.key));
    x.values[e.property] = e.value; x.days[e.property] = e.day ?? null; x.ai[e.property] = aiFields(e).includes("value");
  }
  return out;
}

/** The fields of a kind entered here that hold words of whoever filled them: not a choice, a name of its own, or another thing's. */
const FREE = Object.fromEntries(Object.values(ACTIONS).filter((a) => a.fills).map((a) => [a.fills, Object.entries(a.inputs).filter(([, i]) => i.type === "text" && !i.choices && !i.thing).map(([k]) => k)]));
const freeOf = (kind, def) => FREE[kind] ?? (def.own ? Object.keys(def.fields).filter((p) => def.fields[p].type === T && p !== def.keyProp && !def.choices?.[p]) : []);
/**
 * What the owner entered of one kind (its def), at most max, checked, as rows of that kind; anything dated after the cut left out.
 * What their AI filled is known by the field it filled (_ai), and its words carry their mark from here to wherever they are
 * shown (lib/ai_words.js aiText). theirs(v): a name their files or their map hold is theirs, whoever put it in the field.
 */
function enteredRows(kind, def, list, cut, max, theirs) {
  const props = def.fields;
  const dateField = Object.keys(props).find((p) => props[p].type === D);
  return (Array.isArray(list) ? list.slice(0, max) : [])
    .filter((e) => e && typeof e === "object" && def.required.every((p) => e[p] != null && e[p] !== ""))
    // an own kind's dates may lie ahead (the next service), so what was known on the day is told by when it was entered
    .filter((e) => { const when = def.own ? e.day : dateField && e[dateField]; return !cut || !when || when <= cut; })
    .map((e) => {
      const r = {};
      for (const [p, f] of Object.entries(props)) r[p] = e[p] == null || e[p] === "" ? null : f.type === N ? Number(e[p]) : f.type === Y ? !!e[p] : String(e[p]);
      // the line of the owner's sheet it was read from (lib/entered_import.js), where it came from a sheet
      r._cite = { file: ENTERED, day: e.day ?? null, by: e.by ?? null, ...(Number.isInteger(e.line) ? { lines: [e.line], sheet: e.sheet ?? null } : {}) };
      // what a box of their sheet said that is no day or number ("ASAP"), while nothing stands in it; and the time beside its day, while it says that day
      const wrote = Object.entries(e._wrote ?? {}).filter(([p, w]) => Object.hasOwn(props, p) && typeof w === "string" && (isStamp(w) ? withTime(e, p) === w : r[p] == null)); if (wrote.length) r._wrote = Object.fromEntries(wrote);
      const by = aiFields(e).filter((p) => Object.hasOwn(props, p));
      if (by.length) { r._ai = by; for (const p of freeOf(kind, def)) if (by.includes(p) && typeof r[p] === "string" && !theirs(r[p])) r[p] = aiText(r[p]); }
      return r;
    });
}

// ── checking and applying an action ──
/** Said to whoever may not see costs and prices: what the answer changes would give them away (lib/access.js, veil). */
export const ASK_BOX = "Ask the owner how many are in one box. It takes seeing costs and prices to say it.";
/**
 * An action as asked: its name, its target { kind, key } (the thing it acts on) and its inputs, checked against the
 * map. Each input's value is of its type; a value that must name a thing names one of the owner's own (matched as
 * the map matches it). { action: { name, target, args } } or { say } (what to fix, in plain words).
 */
export function checkAction(name, target, args, ont, { who = "owner" } = {}) {
  const a = has(ACTIONS, name) ? ACTIONS[name] : null;
  if (!a) return { say: `There is no action "${tidy(String(name), 40)}". The actions: ${Object.keys(ACTIONS).join(", ")}.` };
  if (!whoMay(name).includes(who)) return { say: `Only ${orList(whoMay(name))} can ${name.replace(/_/g, " ")}.` };
  const kind = target?.kind, K = ont.kinds;
  if (!has(K, kind)) return { say: `An action acts on one thing: a kind (${Object.keys(K).join(", ")}) and its key.` };
  const aKind = article(K[kind].name.toLowerCase()), can = ont.editable(kind);
  if (a.edits && !can.length) return { say: `Nothing on ${aKind} is set by hand: it all comes from your files.` };
  if (a.on !== "*" && a.on !== kind) return { say: `${name} acts on a ${THINGS[a.on].name.toLowerCase()}, not a ${K[kind].name.toLowerCase()}.` };
  const thing = ont.get(kind, target.key);
  if (!thing) return { say: `No ${K[kind].name.toLowerCase()} "${tidy(String(target.key ?? ""), 60)}" in your business.` };
  const refused = a.guard?.(thing);
  if (refused) return { say: refused };
  const raw = args && typeof args === "object" ? args : {};
  // checked once, an action carries the code of the item it names; checked again (at the owner's yes) that code says which item
  const coded = a.inputs.item?.thing === "item" && a.fills && THINGS[a.fills].fields.code && raw.code != null && raw.item != null;
  const unknown = Object.keys(raw).filter((k) => !has(a.inputs, k) && !(coded && k === "code"));
  if (unknown.length) return { say: `${name} takes ${Object.keys(a.inputs).join(", ")}; not ${unknown.join(", ")}.` };
  const out = {};
  for (const [k, spec] of Object.entries(a.inputs)) {
    let v = raw[k];
    if (v == null || v === "") { if (spec.required) return { say: `${name} needs ${k}: ${spec.means}.` }; continue; }
    if (spec.type === "number") { v = typeof v === "string" ? Number(v.replace(/[$,\s]/g, "")) : v; if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return { say: `${k} is a number of 0 or more.` }; }
    else if (spec.type === "date") { if (!isDay(v)) return { say: `${k} is a day, written YYYY-MM-DD.` }; }
    else { v = tidy(String(v), spec.max ?? 120); if (!v) return { say: `${name} needs ${k}: ${spec.means}.` }; }
    if (spec.choices && !spec.choices.includes(v)) return { say: `${k} is one of ${spec.choices.join(", ")}.` };
    if (spec.thing) {
      if (coded && k === "item") v = tidy(String(raw.code), 120);
      // an order is looked for among this customer's own: another customer's invoice of the same number is not it
      const hit = spec.thing === "item" ? ont.itemByName(v) : spec.thing === "order" ? ont.get("order", orderOf({ account: thing.account, order: v }, ont))?._key : ont.get(spec.thing, v)?._key;
      if (!hit && spec.thing === "order") return { say: `No order "${v}" for ${thing.account} in your business.` };
      if (!hit) return { say: `No ${THINGS[spec.thing].name.toLowerCase()} "${v}" in your business.` };
      let item = spec.thing === "item" ? ont.get("item", hit) : null;
      if (item && fold(v) !== fold(item.code)) {
        const same = new Map(ont.things("item").filter((i) => fold(i.item) === fold(v)).map((i) => [i._key, i]));
        const bare = [...same.values()].find((i) => !i.code);
        if (bare) item = bare;   // the coded ones can be asked for by code, this one only by its name
        else if (same.size > 1) return { say: `More than one of your items is called "${v}": ${[...same.values()].map((i) => i.code).join(", ")}. Write the code of the one you mean.` };
      }
      // a new entry that can hold the item's code keeps it: a name can change or be shared, the code does not
      if (item?.code && a.fills && THINGS[a.fills].fields.code) out.code = item.code;
      v = item ? item.item : ont.get(spec.thing, hit)._title;
    }
    out[k] = v;
  }
  if (a.edits) {
    if (out.property === "box_of" && kind === "item" && !can.includes("box_of")) return { say: ASK_BOX };
    if (!can.includes(out.property)) return { say: `On ${aKind} you can set ${(K[kind].own ? can.map(inWords) : can).join(", ")}.` };
    const f = ont.propertiesOf(kind)[out.property];
    if (K[kind].entered) {
      const r = readValue(K[kind], out.property, out.value);
      if (r.say) return r;
      const o = namesOne(kind, out.property, r.v, ont);
      if (o.say) return o;
      out.value = o.v;
    } else if (f.type === N) { const v = Number(String(out.value).replace(/[$,\s]/g, "")); if (!Number.isFinite(v) || v < 0) return { say: `${out.property} is a number of 0 or more.` }; if (out.property === "box_of" && !(v > 0)) return { say: "How many are in one box is a number over 0. Type 1 if both count it the same way." };
      const far = SENSIBLE[out.property]?.(v); if (far) return { say: far }; out.value = v; }
  }
  return { action: { name, target: { kind, key: thing._key, title: thing._title, ...(a.edits && K[kind].entered ? { entered: true } : {}) }, args: out, who } };
}

/**
 * What a checked action writes. Pure: the caller keeps it. id names a new thing entered; day is the day it was asked.
 *   { entry: { kind, row } }            a new thing to add to setup.entered[kind]
 *   { set: { kind, key, values } }      properties of an entered thing to change
 *   { edit: { kind, key, property, value, day } }   a value set over a file's, to add to setup.edits
 *   { mark: { key, did, day } }         what became of a purchase order's line (lib/order_marks.js)
 *   { hand: { to, target, args } }      a draft or a watch, for the part that keeps it
 * and always { log }: what was done, to what, by whom, on what day, for the business's log of actions taken (who
 * changed what, and when, answerable months later).
 */
export function applyAction(action, { id, day } = {}) {
  const log = { action: action.name, kind: action.target.kind, key: action.target.key, args: action.args, who: action.who ?? "owner", day: day ?? null, ...(id ? { id } : {}) };
  return { ...written(action, { id, day }), log };
}
/** Numbers no shop means, said back in words: a slip of the key in one of these is a wrong order. */
const SENSIBLE = {
  box_of: (v) => (v < 1 ? "How many are in one box is 1 or more." : v > 100000 ? "No box holds that many. Type how many are in one box, or 1 if both count it the same way." : null),
  bill_days: (v) => (v > 180 ? "That is more than half a year. Type how many days after the goods the bill comes, or 0 if it comes with them." : null),
  lead_days: (v) => (v > 730 ? "That is more than two years. Type how many days an order takes to arrive." : null),
};
function written(action, { id, day }) {
  const a = ACTIONS[action.name], target = action.target;
  if (a.fills) {
    const l = LINKS[a.link];
    const kind = a.fills, def = THINGS[kind];
    const keyField = Object.keys(def.fields)[0];
    const row = { [keyField]: id, ...action.args, day: day ?? null, by: "action" };
    // the target is the thing on the link's far end: a customer's name, or the item a material goes into
    if (l.from === target.kind && l.to === kind) row[{ item: "made", supplier: "supplier" }[target.kind] ?? "account"] = target.title;
    if (kind === "quote") row.status = "open";
    if (kind === "job") row.status = "open";
    if (kind === "answer" || kind === "correction") row.date = day ?? null;
    return { entry: { kind, row } };
  }
  // a thing entered here has no file under it, so its value is changed where it is kept, not laid over
  if (a.edits && target.entered) return { set: { kind: target.kind, key: target.key, values: { [action.args.property]: action.args.value } } };
  if (a.lays) return { edit: { kind: target.kind, key: target.key, property: a.lays.property, value: action.args[a.lays.from], day: day ?? null } };
  if (a.marks) return { mark: { key: target.key, did: action.args.did, day: action.args.day ?? null } };
  if (a.edits) return { edit: { kind: target.kind, key: target.key, property: action.args.property, value: action.args.value, day: day ?? null } };
  if (a.sets) return { set: { kind: target.kind, key: target.key, values: { ...action.args, ...(a.fixed ?? {}) } } };
  return { hand: { to: a.hands, target, args: action.args } };
}
