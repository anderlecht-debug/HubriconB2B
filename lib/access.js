/**
 * People and access (docs/build/ACCESS.md): who on an owner's team may see and do what. The owner adds a person in
 * Settings with a role; costs and prices are held back here, on the server, before any screen is drawn, so what a
 * person may not see never reaches their browser.
 *
 *   ROLES                     each role: what it is, and whether it starts with costs and prices
 *   seatOf(person)            { role, costs, prices, full } of a client_users seat or a business_people row
 *   hidden(seat)              what is held back: some of ["costs", "prices"]
 *   blind(inputs, seat)       the files with every figure this person may not see made one, each line marked veiled so nothing
 *                             is read from it
 *   veil(ont, seat)           one business's map (lib/ontology.js ontologyOf) as this person sees it: the map of the blind
 *                             files, with what they may not see taken out of every thing, link, count and file line. So what
 *                             is worked out for them, how many there are and what is asked about them included, can't turn on
 *                             a figure they may not see. given: those files, for whatever works something out beside the map
 *   mayGive(seat)             may this person give work on a list to someone else (lib/work.js)?
 *   mayAsk(seat, method, url, body)   may this seat ask this of /api/owner? Refused unless listed
 *   worksOn(seat)             the kinds of row on Today this person can work: they may see what it stands on and take its action
 *   mayPress(seat, asked)     may they make this press on such a row (lib/today_press.js)?
 *
 * Every dollar and percent on the map is a cost, a price or marked open in NEEDS. One nobody has marked is held back
 * from anyone who does not see both, and lib/access.test.mjs fails until it is marked.
 *
 * Pure: no clock, no storage, no network, and nothing here needs a server, so the page can read ROLES.
 */
import { SHARED, fold, mayTake, ontologyOf } from "./ontology.js";

export const ROLES = {
  owner: { name: "Owner", means: "Sees and does everything, and says who else may.", costs: true, prices: true },
  manager: { name: "Manager", means: "Runs the business with you: the files, the lists and the map. Your plan, your people and your AI's key stay yours.", costs: true, prices: true },
  sales: { name: "Sales", means: "Customers, orders and prices. Logs quotes and jobs.", costs: false, prices: true },
  office: { name: "Office", means: "Orders, payments and what is owed. Logs quotes and jobs, and marks jobs done.", costs: false, prices: true },
  warehouse: { name: "Warehouse", means: "Items, stock, orders and jobs, with no dollars. Marks jobs done.", costs: false, prices: false },
};
/** The roles an owner gives out: everyone's but their own. */
export const GIVEN = Object.keys(ROLES).filter((r) => r !== "owner");

const OWNER = Object.freeze({ role: "owner", costs: true, prices: true, full: true });
export function seatOf(person = null) {
  if (person?.role === "owner") return OWNER;
  const role = GIVEN.includes(person?.role) ? person.role : "warehouse";
  const costs = person?.sees_costs === true, prices = person?.sees_prices === true;
  // Today and Hubris read costs and prices throughout, so only a manager who sees both opens them
  return { role, costs, prices, full: role === "manager" && costs && prices };
}
/** May this person give work on a list to someone else (lib/work.js)? Anyone may take a row nobody has, and mark their own. */
export const mayGive = (seat) => ["owner", "manager"].includes(seat.role);
export const hidden = (seat) => ["costs", "prices"].filter((k) => !seat[k]);

// ── what is a cost and what is a price ──
/** Kinds of thing that are nothing but a cost or a price: held back whole. */
const KIND_NEEDS = { price: ["prices"], agreed_price: ["prices"], supplier_bill: ["costs"] };
/** Each dollar or percent property, and what a person must see to read it. A margin gives a cost away beside a price. */
export const NEEDS = {
  customer: { gap_this_long_pct: [], spend_usd: ["prices"], returned_usd: ["prices"], credited_usd: ["prices"], avg_order_usd: ["prices"], last_order_usd: ["prices"], last_4_weeks_usd: ["prices"], usual_4_weeks_usd: ["prices"], spend_change_pct: ["prices"], open_usd: ["prices"] },
  item: { sales_usd: ["prices"], returned_usd: ["prices"], credited_usd: ["prices"], last_price_usd: ["prices"], list_price_usd: ["prices"], last_cost_usd: ["costs"], margin_pct: ["costs", "prices"], cost_open: ["costs"] },
  price: { unit_price_usd: ["prices"], change_pct: ["prices"] },
  order: { total_usd: ["prices"], returned_usd: ["prices"], credited_usd: ["prices"], left_usd: ["prices"], past_due_usd: ["prices"] },
  order_line: { unit_price_usd: ["prices"], amount_usd: ["prices"] },
  return: { amount_usd: ["prices"] },
  payment: { amount_usd: ["prices"] },
  supplier: { spend_usd: ["costs"] },
  supplier_bill: { unit_cost_usd: ["costs"], amount_usd: ["costs"] },
  agreed_price: { unit_price_usd: ["prices"] },
  correction: { should_be_usd: ["costs", "prices"], amount_usd: ["costs", "prices"] },
  quote: { total_usd: ["prices"] },
  quote_line: { unit_price_usd: ["prices"], amount_usd: ["prices"] },
  job: { price_usd: ["prices"] },
  material: { unit_cost_usd: ["costs"] },
};
const MONEY = new Set(["$", "%"]);
export const PACE = new Set(["a_week", "days_left", "running_low", "trend", "order_qty"]);
/** What is no figure itself, and gives one away to whoever may set it: try box sizes until the question stops, and the cost is known. */
const TELLS = new Set(["box_of"]);
/** Words that make a property of a business's own kind money, since its unit and meaning are written by hand. */
export const OWN_MONEY = /[$%€£]|\b(usd|dollars?|cents?|percent|pct|prices?|priced|costs?|rates?|margins?|markups?|profits?|revenue|paid|pays?|wages?|salary|spend|spent|worth|value|fees?|charges?|charged|landed|ow(?:e|es|ed|ing)|discounts?|rebates?|earnings?|turnover|income|expenses?|profitab\w*|eur|gbp|cad|aud|bills?|billed|budget|quoted?)\b/;
/** A heading that says it counts things: "Qty", "Qty to make", "How many", "Pieces left". One with a figure, a "per" or a break in it ("Qty 100", "Pcs") may stand over prices. */
const COUNTS = /\b(?:qty|qnty|quantity|quantities|how many|(?:number|no|count) of|(?:pcs|pieces|units) (?:to|left|made|done|needed|ordered|short|on|in|out|shipped|per order))\b/, NO_COUNT = /\d|\b(?:per(?! order)|each|ea|breaks?|amounts?|amt|balances?|credits?|deposits?|commissions?|tax|taxes|payroll|payments?|money|cash|funds?)\b/;
/** And one that says it counts what is on the shelf: "On hand", "In stock", "Reorder at", "Min stock". A sum of it ("Total in stock") may be what it is worth. */
const SHELF = /^stock$|\b(?:on hand|in stock|re ?order (?:at|point|pt|level|when|below)|safety stock|par level|stock (?:level|count|on hand)|(?:min|max|minimum|maximum) (?:on hand|stock|level|to keep))\b/, NO_SHELF = /\b(?:totals?|sum|sales|ext|extended|sell|selling|sold|list|retail|wholesale|low|high|terms|limit)\b/;
/** Short words that say nothing alone ("Min" may be the least they sell it for), and count things where they stand beside one of those. */
const BESIDE = /^(?:min|max|minimum|maximum|par|on order|back ?orders?|back ?ordered|committed|allocated|reserved|available|incoming|order (?:at|when|below))$/;
/** What is money, whatever it is called beside: never asked about. */
const MONEYED = /\b(?:amounts?|amt|balances?|credits?|deposits?|commissions?|tax|taxes|payroll|payments?|money|cash|funds?)\b/;
const spoken = (p) => String(p).replace(/_/g, " ").toLowerCase().trim(), shelved = (s) => SHELF.test(s) && !NO_COUNT.test(s) && !NO_SHELF.test(s) && !OWN_MONEY.test(s), least = (s) => OWN_MONEY.test(s) && /\b(?:min|max|minimum|maximum|low|high|lowest|highest|least|most)\b/.test(s);
/** beside: the other headings of the same list. */
export const countsThings = (p, beside = []) => { const s = spoken(p), all = beside.map(spoken); return (COUNTS.test(s) && !NO_COUNT.test(s)) || shelved(s) || (BESIDE.test(s) && all.some(shelved) && !all.some(least)); };
/** The numbers of a list of their own that are held back for want of a unit alone: nothing in their words speaks of money, and nothing says they count (lib/counts_said.js). */
export const heldForUnit = (ont, kind) => { const def = ont.kinds[kind]; return def?.own && !def.piece ? Object.entries(def.fields).filter(([p, f]) => f.type === "number" && !f.unit && p !== def.keyProp && !countsThings(p, Object.keys(def.fields)) && !OWN_MONEY.test(`${spoken(p)} ${f.means}`.toLowerCase()) && !MONEYED.test(spoken(p))).map(([p]) => p) : []; };
/** What a paper is called, and no figure: "Quote #", "Invoice no", "Bill number". The list it names opens, and its dollars stay marked. */
const PAPER_NAME = /^(?:(?:our|their|customer|supplier|vendor) )?(?:quotes?|bills?|invoices?|estimates?)(?: (?:#|no|nos|number|num|id|ref|reference))$/;
/** A list of what was quoted to customers: its amounts are what the customer pays, so whoever sees prices reads them, as on a quote logged here (NEEDS.quote). One with a word of buying in it is not. */
const QUOTED = /\b(?:quotes?|quotations?|estimates?)\b/, ASKED = /^(?:(?:quoted?|total|our|the) )*(?:amounts?|amt|prices?|totals?|quoted?|values?|worth)(?: (?:quoted|usd|total|amount|price))?$/, BUYING = /\b(?:costs?|margins?|markups?|profits?|suppliers?|vendors?|buy|buying|bought|purchas\w*|rfqs?|subs?|subcontract\w*)\b/;
const toCustomers = (kind, def) => { const ps = Object.keys(def.fields).map(spoken); return QUOTED.test(`${spoken(kind)} ${def.plural ?? ""}`.toLowerCase()) && ps.some((p) => /\bcustomers?\b|\bclients?\b|\baccounts?\b/.test(p)) && ![spoken(kind), String(def.plural ?? "").toLowerCase(), ...ps].some((p) => BUYING.test(p)); };
/** What a person must see to read a property, or a whole kind. shape: the map's own (lib/ontology.js), its own kinds included. */
export function needsOf(kind, prop = null, shape = SHARED) {
  const def = shape.kinds[kind], both = ["costs", "prices"];
  if (def?.own) {
    // a number nobody gave a unit could be dollars, so it is held back as well, unless its own heading says it is a count
    const money = (p) => { const f = def.fields[p]; return !f || (!(f.type === "text" && !f.unit && PAPER_NAME.test(spoken(p)) && !OWN_MONEY.test(String(f.means ?? "").toLowerCase().replace(spoken(p), "")))) && ((f.type === "number" && !f.unit && !countsThings(p, Object.keys(def.fields))) || OWN_MONEY.test(`${p.replace(/_/g, " ")} ${f.unit ?? ""} ${f.means}`.toLowerCase())); };
    if (prop != null && money(prop) && ASKED.test(spoken(prop)) && toCustomers(kind, def)) return ["prices"];
    // named or shown by a figure, a thing gives it away wherever it is listed: the whole kind is held back
    return (prop == null ? [def.keyProp, def.titleProp].some(money) : money(prop)) ? both : [];
  }
  const whole = KIND_NEEDS[kind] ?? [];
  if (prop == null) return whole;
  const f = shape.propertiesOf(kind)[prop];
  const own = NEEDS[kind]?.[prop] ?? (!f || MONEY.has(f.unit) || /_(usd|pct)$/.test(prop) ? ["costs", "prices"] : []);
  return [...new Set([...whole, ...own])];
}

const blinded = new WeakMap(), FILES = { rows: "prices", bills: "costs", pos: "costs", sheet: "costs" };
export function blind(inputs, seat) {
  const k = `${seat.costs} ${seat.prices}`;
  if (!inputs || (seat.costs && seat.prices) || inputs.blind === k) return inputs;
  const had = blinded.get(inputs) ?? blinded.set(inputs, new Map()).get(inputs);
  if (had.has(k)) return had.get(k);
  // a dollar a unit; a credit stays a credit and a free line free, since an order is counted by it: so nothing hidden can order, count or word a list, whoever forgot it could
  const one = (r) => ({ ...r, veiled: true, ...(r.cents == null ? {} : { cents: Math.sign(r.cents) * 100 * Math.abs(r.qty || 1) }), ...(r.unitCents == null ? {} : { unitCents: 100 }), ...(r.unitExact == null ? {} : { unitExact: 1 }) });
  had.set(k, { ...inputs, blind: k, ...Object.fromEntries(Object.entries(FILES).filter(([f, need]) => !seat[need] && inputs[f]).map(([f]) => [f, inputs[f].map(one)])) });
  return had.get(k);
}

/**
 * The map as one person sees it. Reads go to the whole map and come back with what is held back emptied, so a link or
 * a count stays right while its dollars are gone. hides(kind, prop) lets a screen say "Hidden" in place of "No value".
 */
export function veil(full, seat) {
  if (seat.costs && seat.prices) return full;
  const given = blind(full.given, seat), ont = given ? ontologyOf(given, full.asOf) : full;
  // a pace counted on invoice lines that carry no quantity is counted in dollars (lib/stock.js), so for that item it is a
  // price, and so is what is worked out from it
  let bare = null;
  const inDollars = (x) => (bare ??= new Set(ont.things("order_line").filter((l) => l.qty == null).map((l) => fold(l.code ?? l.item)))).has(fold(x.code ?? x.item));
  const hides = (kind, prop = null, thing = null) => needsOf(kind, prop, ont).some((k) => !seat[k])
    || (!seat.prices && kind === "stock" && PACE.has(prop) && thing != null && inDollars(thing));
  const whole = new WeakMap(), seen = new WeakMap(), lists = new Map();
  const cover = (x) => {
    if (!x) return null;
    if (whole.has(x)) return x;
    if (hides(x._kind)) return null;
    if (!seen.has(x)) {
      const y = Object.defineProperties({}, Object.getOwnPropertyDescriptors(x));
      for (const p of Object.keys(ont.propertiesOf(x._kind))) if (hides(x._kind, p, x)) y[p] = null;
      if (x._wrote) Object.defineProperty(y, "_wrote", { value: Object.fromEntries(Object.entries(x._wrote).filter(([p]) => !hides(x._kind, p, x))), configurable: true });
      whole.set(y, x); seen.set(x, y);
    }
    return seen.get(x);
  };
  const under = (x) => whole.get(x) ?? x;
  const all = (xs) => xs.map(cover).filter(Boolean);
  const v = {
    asOf: ont.asOf, day: ont.day, dueTo: ont.dueTo, waits: ont.waits, waitsBills: seat.costs ? ont.waitsBills : "", files: ont.files, read: ont.read, given, seat, hides,
    kinds: ont.kinds, links: ont.links, propertiesOf: ont.propertiesOf, linksOf: ont.linksOf, actionsOf: ont.actionsOf,
    editable: (kind) => ont.editable(kind).filter((p) => !hides(kind, p) && !(kind === "item" && TELLS.has(p))),
    // the joins waiting are the owner's to answer, and their reasons may carry figures
    joined: [], proposals: [], get doubts() { return ont.doubts; },
    same: ont.same, itemByName: ont.itemByName,
    things(kind) {
      if (hides(kind)) return [];
      if (!lists.has(kind)) {
        // an order by dollars says who is biggest, so every kind comes by name
        lists.set(kind, all(ont.things(kind)).sort((a, b) => String(a._title).localeCompare(String(b._title)) || String(a._key).localeCompare(String(b._key))));
      }
      return lists.get(kind);
    },
    back: (kind) => (hides(kind) ? [] : all(ont.back(kind))),
    get: (kind, key) => (hides(kind) ? null : cover(ont.get(kind, key))),
    linked: (row, link, opts) => all(ont.linked(under(row), link, opts)),
    walk(start, path = [], opts) {
      let here = start.keys ? start.keys.map((k) => v.get(start.kind, k)).filter(Boolean) : v.things(start.kind);
      for (const link of path) here = [...new Set(here.flatMap((r) => v.linked(r, link, opts)))];
      return here;
    },
    source(thing, opts) {
      const src = ont.source(under(thing), opts);
      // the file says which it is: a sales export carries prices, every other file costs; one it can't tell needs both
      const which = Object.entries(ont.files ?? {}).filter(([, name]) => name && name === src.held).map(([k]) => (k === "invoices" ? "prices" : "costs"));
      const ok = (which.length ? which : ["costs", "prices"]).every((k) => seat[k]);
      return ok ? src : { ...src, lines: src.lines.map((l) => ({ ...l, ...("unit_usd" in l ? { unit_usd: null } : {}), ...("amount_usd" in l ? { amount_usd: null } : {}) })) };
    },
    describe() {
      const d = ont.describe();
      return { ...d,
        kinds: d.kinds.filter((k) => !hides(k.kind)).map((k) => ({ ...k, properties: k.properties.filter((p) => !hides(k.kind, p.property)) })),
        links: d.links.filter((l) => !hides(l.from) && !hides(l.to)) };
    },
  };
  return v;
}

// ── what each seat may ask of /api/owner ──
// The plan, the people, the AI's key and three of setup's answers (the bank step, "Yes, this is my business" and opening
// Today, lib/onboarding.js) are not listed: they are the owner's own to give
const GETS = { full: ["account", "business", "today", "stamp", "sent"], map: ["business", "today", "stamp"] };
const POSTS = { full: ["file", "drop", "wait", "number", "pair", "one_bill", "take_out", "own", "gap", "join", "names", "act", "move", "quote", "changes", "memory", "paper", "sheet", "define", "shape", "build", "page", "work", "press", "rule", "intro", "paperwork", "report", "software", "made", "stands"], map: ["stands", "software", "made", "act", "move", "quote", "changes", "work", "intro", "paperwork", "press"] };
/** What a press on a row of Today does on the map. The rest (a new price, handled, put off, right as it is) are for whoever runs the business. */
const PRESSES = { __proto__: null, heard: "heard_from", came: "mark_order", canceled: "mark_order", coming: "mark_order" };
export const worksOn = (seat) => [...(seat.prices && mayTake(seat.role, "heard_from") ? ["quiet", "unpaid", "dropped", "talk"] : []), ...(mayTake(seat.role, "mark_order") ? ["not_arrived"] : [])];
/** Taking one back is checked again where it is done: only whoever pressed it may. */
export const mayPress = (seat, asked) => Boolean(seat?.full) || (asked?.do === "undo" ? worksOn(seat).length > 0 : typeof asked?.do === "string" && PRESSES[asked.do] != null && mayTake(seat.role, PRESSES[asked.do]));
export function mayAsk(seat, method, url, body = null) {
  if (seat.role === "owner") return true;
  const which = seat.full ? "full" : "map";
  if (method === "GET") return [...new URL(url).searchParams.keys()].every((k) => GETS[which].includes(k));
  if (method !== "POST" || !body || typeof body !== "object" || Array.isArray(body)) return false;
  // account rides along with some answers, and once is the press's own id (lib/once.js); neither names a request of its own
  const asked = Object.keys(body).filter((k) => k !== "account" && k !== "once");
  // one ask at a time, so the log's line is what was asked
  // many edits at once (lib/bulk_edit.js) are the edit action many times over, so they are for whoever may take that
  return asked.length === 1 && POSTS[which].includes(asked[0]) && (asked[0] !== "changes" || mayTake(seat.role, "edit")) && (asked[0] !== "press" || mayPress(seat, body.press));
}
export const NOT_YOURS = "Your role doesn't include that one. The owner can change it in Settings, under Your people.";
