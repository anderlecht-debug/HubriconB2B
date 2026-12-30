/**
 * The recipe book: tools on the ontology that were each put to an owner's gap and measured against what was true
 * (scripts/trial/ontology_bench.mjs, docs/build/ONTOLOGY.md, "Measured"). Hubris's builder starts from the one that
 * fits what the owner said and fills its few inputs (an item, a kind of customer, a number of days) instead of writing
 * a tool from nothing; what it builds is still a tool spec, checked by checkTool, never code. A recipe is written for
 * no one business: every input is a name or a number the owner's own words or files supply.
 *
 *   RECIPES[id]         { problem, means, says: [what an owner says], inputs: { name: { type, means, required?,
 *                       default? } }, build(inputs) -> a tool spec, said(inputs, itemName) -> what the list is, as
 *                       the middle of a sentence, row(v, end) -> one row's sentence from its shown values (end: the
 *                       files' last day), needs(inputs of
 *                       the business) -> the file or fact it waits for, or null }
 *   recipe(id, inputs)  { tool } (checked) or { say }
 *
 * Pure: no clock, no storage, no network.
 */
import { checkTool } from "./tool.js";
import { inLast, lastDay } from "./last_day.js";
import { AMOUNTS } from "./order_amounts.js";
import { priceSaid } from "./unit_cost.js";
import { offSaid } from "./orders.js";

const P = (property, op, value) => ({ property, op, value });
const C = (id, name, formula, unit = null, of = undefined) => ({ block: "calculation", id, name, formula, ...(unit ? { unit } : {}), ...(of ? { of } : {}) });
const table = (show, sort, limit = 20) => ({ id: "rows", block: "table", show, sort, limit });
const details = (actions) => ({ id: "one", block: "details", actions });
/** The other prices the same customer paid for the same item, the last day of each before this one began, in the last year. */
const BEFORE = [P("item", "=", { outer: "item" }), P("to", "<", { outer: "from" }), P("to", ">=", inLast(365))];
const watch = (days = "every day", then) => ({ id: "watch", block: "check", days, ...(then ? { then } : {}) });
const lines = (item) => ({ path: ["places", "has_line"], where: [P("code", "=", item)] });
/** How many orders have the item on them: an invoice with two lines of it, or two sizes of it, is one order. */
const orders = (item) => ({ count: { ...lines(item), per: "has_line" } });
const avgOf = (path, property, from, to) => ({ avg: { path, property, where: [P("date", ">=", from), ...(to ? [P("date", "<", to)] : [])] } });
const margin = (price, cost) => ({ op: "*", a: { op: "/", a: { op: "-", a: { property: price }, b: { property: cost } }, b: { property: price } }, b: { number: 100 } });
const ago = (n) => `${n} days ago`;
/** The first day of the last n days, the last day in the files being one of them: "in the last year" is 365 days, not 366. */
const less = (a, b) => ({ op: "-", a: { property: a }, b: { property: b } });
const pctOf = (a, b) => ({ op: "pct", a: { property: a }, b: { property: b } });
/**
 * What an item cost each a few months back, on the last bill more than 90 days ago from the supplier of its last one:
 * credits and free samples left out, and never an average, which is a price no bill had. Another supplier's price is not
 * one theirs rose from. Two prices that day: the dearer, so a rise is never made to look bigger than it was.
 */
const theirs = [P("supplier", "=", { outer: "supplier" }), P("credit", "=", false), P("unit_cost_usd", ">", 0), P("ahead", "=", false)];
const billedThen = [C("ago", "days_ago", { days_since: { property: "date" } }, "days", "supplier_bill"),
  C("on", "cost_then_days_ago", { min: { path: ["bill_item"], property: "days_ago", where: [P("days_ago", ">", 90), P("days_ago", "<=", 150), ...theirs] } }, "days"),
  C("then", "cost_then", { max: { path: ["bill_item"], property: "unit_cost_usd", where: [P("days_ago", "=", { outer: "cost_then_days_ago" }), ...theirs] } }, "$")];
/** How many of their bills since were kept only to the cent where the price has a part of one: with any, the rise can't be known (lib/unit_cost.js). */
const unsure = C("unsure", "cost_unsure", { count: { path: ["bill_item"], where: [P("cost_rounded", "=", true), P("days_ago", "<=", 150), theirs[0]] } }, "count");
/**
 * Bills are often sent ahead of the invoices, and every day here is counted from the invoices' last one: a rise on Monday's bill is
 * news though the invoices stop on Friday. A bill further ahead than a month has its year or month mistyped.
 */
const AHEAD = -31;
/** Every bill from the first at a higher price than the old one. */
const sinceRise = (property) => ({ sum: { path: ["bill_item"], property, where: [P("days_ago", "<=", { outer: "went_up_days_ago" }), P("days_ago", ">=", AHEAD), ...theirs] } });
const I = (type, means, extra = {}) => ({ type, means, ...extra });
/**
 * What the item usually sold for around the last day this price was paid (the middle of everyone else's prices then, so one
 * customer's high price or one slip of the keyboard is never what the rest are held against), and what the difference
 * comes to over what this customer bought of it in the last year.
 */
const behindList = [
  C("list", "usual_usd", { median: { path: ["price_item", "price_item"], property: "unit_price_usd", where: [P("account", "!=", { outer: "account" }), P("from", "<=", { outer: "to" }), P("to", ">=", { outer: "to" })] } }, "$"),
  C("behind", "behind_pct", { op: "pct", a: { property: "unit_price_usd" }, b: { property: "usual_usd" } }, "%"),
  C("bought", "bought_in_a_year", { sum: { path: ["price_item", "line_item"], property: "qty", where: [P("account", "=", { outer: "account" }), P("date", ">=", inLast(365))] } }, "units"),
  C("worth", "worth_usd", { op: "*", a: { op: "-", a: { property: "usual_usd" }, b: { property: "unit_price_usd" } }, b: { property: "bought_in_a_year" } }, "$"),
];
/** Past this many days a customer is long gone, and a price is an old one: neither is this week's call. */
export const STILL = 180;
/** Further under than this and the price is more likely mistyped than left behind: "Worth a look" (lib/odd.js) shows it. */
const MISTYPED = -50;
// how a recipe says its numbers and days, and what it waits for
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const N = (n, one) => (n == null ? `no ${one}s` : `${n.toLocaleString("en-US")} ${n === 1 ? one : `${one}s`}`);
const U = (n) => (n == null ? "nothing" : `${Math.round(n) < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toLocaleString("en-US")}`);
/** What came back, where the row's total would look odd beside its orders without it: ", after $52 returned". */
const off = (v) => { const s = offSaid(100 * (v.returned_usd ?? 0), 100 * (v.credited_usd ?? 0)); return s ? `, ${s}` : ""; };
const E = (n) => (n == null ? "no price" : priceSaid(n));
const R = (v) => (v == null ? "none" : `${Math.abs(v) >= 10 ? Math.round(v) : Math.round(v * 10) / 10}%`);
/** A day as people say it, with its year once it is not this year's: "Feb 24" of last year reads as this February. */
const D = (iso, end) => (iso ? `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}${end && iso.slice(0, 4) !== end.slice(0, 4) ? `, ${iso.slice(0, 4)}` : ""}` : "none");
const dated = (i, field, say) => ((i.rows ?? []).some((r) => r[field]) ? null : say);
const madeOf = (i) => (i.setup?.entered?.material?.length ? null : "what your products are made of, added on each item's page in Your business");
const kindWhere = (kind) => (kind ? [P("kind", "=", kind)] : []);

/** The first and last day on the owner's invoices, worked out once for one reading of them. */
const firsts = new WeakMap();
const spanOf = ({ rows, today } = {}) => {
  if (!rows?.length) return [];
  if (!firsts.has(rows)) firsts.set(rows, rows.reduce((m, { when }) => (when && (!m || when < m) ? when : m), null));
  return [firsts.get(rows), lastDay(rows, today) || null];
};
const dayBefore = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
/** How long a file must run before a first order in it is a customer's first: most customers order inside this. */
const SETTLED = 90;

/**
 * fit(first, end, inputs), where a recipe has one: what its build must know of how far the files go back.
 * An input's min and max hold its number (1 to 3650 unless said); `part` lets it be a part of one.
 */
export const RECIPES = {
  gone_quiet: {
    problem: "keeping customers", means: "Customers past their usual order by more than a number of days and still worth a call: the ones who spend the most first, the long gone left off.",
    says: ["I keep a spreadsheet of who hasn't ordered lately", "who has stopped buying"],
    inputs: { days: I("number", "days past their usual order", { default: 7 }) },
    said: ({ days = 7 }) => `customers more than ${N(days, "day")} past their own usual gap between orders and quiet longer than they almost ever are, the ones who spend the most first. Anyone silent over ${N(STILL, "day")} is left off as long gone`,
    row: (v, end) => `Last order ${D(v.last_order, end)}, ${v.usual_gap_days != null ? `${N(v.days_past_usual, "day")} past their usual` : "longer ago than they go between orders, which come at no steady pace"}. ${U(v.spend_a_year_usd)} with you in the last year.`,
    build: ({ days = 7 }) => ({ name: "Hasn't ordered lately", of: "customer", where: [P("days_past_usual", ">", days), P("gap_this_long_pct", "<", 5), P("days_since_order", "<=", STILL)], filters: ["kind"],
      blocks: [C("year", "spend_a_year_usd", { sum: { path: ["places"], property: "total_usd", where: [P("date", ">=", inLast(365))] } }, "$"),
        { id: "figs", block: "figures", figures: [{ label: "Past their usual", measure: { op: "count" } }, { label: "What they spent in a year", measure: { op: "sum", property: "spend_a_year_usd" } }] },
        table(["account", "last_order", "usual_gap_days", "days_past_usual", "spend_a_year_usd"], [{ by: "spend_a_year_usd", dir: "desc" }]), details(["draft_note", "add_note"]), watch("every day", "draft_note")] }),
  },
  item_lapsed: {
    problem: "keeping customers", means: "Customers who bought one item at least twice and have not for longer than a number of days.",
    says: ["Tell me when a shop stops buying cutting fluid", "which fabricators have gone quiet on zinc primer"],
    inputs: { item: I("text", "the item, by its code", { required: true }), days: I("number", "days since they last bought it", { required: true }), kind: I("text", "only customers of this kind") },
    said: ({ days, kind }, item) => `${kind ? `customers of the kind "${kind}"` : "customers"} that bought ${item} more than once, with none of it in over ${N(days, "day")}`,
    row: (v) => `Last bought it ${N(v.days_since_item, "day")} ago, after ${N(v.times_bought, "order")} of it.`,
    build: ({ item, days, kind }) => ({ name: "Gone quiet on an item", of: "customer", where: [...kindWhere(kind), P("times_bought", ">=", 2), P("days_since_item", ">", days)],
      blocks: [C("times", "times_bought", orders(item), "count"), C("last", "days_since_item", { days_since: { max: { ...lines(item), property: "date" } } }, "days"),
        table(["account", "days_since_item", "times_bought"], [{ by: "days_since_item", dir: "asc" }]), details(["draft_note", "add_note"]), watch("every day", "draft_note")] }),
  },
  late_invoices: {
    problem: "cash", means: "Open invoices past their due day, the longest overdue first; or a row a customer with all they owe past due, the most first.",
    says: ["I chase late invoices by phone on Fridays", "who owes me money"],
    inputs: { late_by: I("number", "only those more than this many days late", { default: 0, min: 0 }), days: I("text", "the day it shows on Today", { default: "Friday" }),
      by: I("text", "a row for each invoice, or for each customer to call", { default: "invoice", choices: ["invoice", "customer"] }) },
    said: ({ late_by = 0, by = "invoice" }) => (by === "customer" ? `customers with invoices ${late_by ? `more than ${N(late_by, "day")} ` : ""}past their due day, the most owed first` : `open invoices ${late_by ? `more than ${N(late_by, "day")} ` : ""}past their due day, the longest overdue first`),
    // the day it is counted to is the due day and the days since: the last day the files say it was unpaid (lib/past_due.js heldTo)
    row: (v, end) => ("late_usd" in v ? `Owes ${U(v.late_usd)} past due on ${N(v.late_invoices, "invoice")}, the oldest ${N(v.oldest_late_days, "day")} late.` : `${U(v.past_due_usd)}, due ${D(v.due, end)}: ${N(v.days_past_due, "day")} late${v.due ? ` on ${D(dayBefore(v.due, -v.days_past_due), end)}` : ""}.`),
    needs: (i) => dated(i, "due", "an invoice export with due dates"),
    build: ({ late_by = 0, days = "Friday", by = "invoice" }) => {
      // a customer whose unused credits cover what is late owes nothing past due, and is never chased: an invoice they cover is no days past due (lib/model.js)
      const where = [P("open", "=", true), P("days_past_due", ">", late_by)], late = { path: ["places"], where };
      return by === "customer" ? { name: "Who owes you past due", of: "customer", where: [P("late_invoices", ">", 0)], filters: ["kind"],
        blocks: [C("n", "late_invoices", { count: late }, "count"), C("usd", "late_usd", { sum: { ...late, property: "past_due_usd" } }, "$"), C("old", "oldest_late_days", { max: { ...late, property: "days_past_due" } }, "days"),
          { id: "figs", block: "figures", figures: [{ label: "Owed and late", measure: { op: "sum", property: "late_usd" } }, { label: "Customers", measure: { op: "count" } }] },
          table(["account", "late_usd", "late_invoices", "oldest_late_days"], [{ by: "late_usd", dir: "desc" }]), details(["draft_note", "add_note"]), watch(days)] }
        : { name: "Past due", of: "order", where, filters: ["account"],
          blocks: [{ id: "figs", block: "figures", figures: [{ label: "Owed and late", measure: { op: "sum", property: "past_due_usd" } }, { label: "Invoices", measure: { op: "count" } }] },
            table(["order", "account", "past_due_usd", "due", "days_past_due"], [{ by: "days_past_due", dir: "desc" }]), details(["add_note"]), watch(days)] };
    },
  },
  prices_behind: {
    problem: "prices and margin", means: "Prices a customer still pays below what the item usually sold for on the same day, what each comes to in a year first; with mistakes_only, less the ones agreed.",
    says: ["the contract prices live in my head", "nobody knows which customer is on which year's sheet"],
    inputs: { mistakes_only: I("yes/no", "leave out prices agreed with the customer", { default: true }) },
    said: ({ mistakes_only = true }) => `prices more than 1% under what your other customers usually pay for the same item, the most money first${mistakes_only ? ", less the ones you agreed" : ""}. Only what was bought in the last ${N(STILL, "day")}, and nothing under half price, which is more likely a typing slip`,
    row: (v) => `Pays ${E(v.unit_price_usd)}; others usually pay ${E(v.usual_usd)}.${v.worth_usd >= 1 ? ` About ${U(v.worth_usd)} over what they bought in the last year.` : ""}`,
    build: ({ mistakes_only = true }) => ({ name: mistakes_only ? "Prices left behind by mistake" : "Prices behind the list", of: "price",
      where: [P("current", "=", true), P("to", ">=", inLast(STILL)), P("behind_pct", "<", -1), P("behind_pct", ">", MISTYPED), ...(mistakes_only ? [P("agreed", "=", 0)] : [])], filters: ["account", "item"],
      blocks: [...behindList, ...(mistakes_only ? [C("agreed", "agreed", { count: { path: ["agreed_for"] } }, "count")] : []),
        table(["account", "item", "unit_price_usd", "usual_usd", "behind_pct", "worth_usd", "to"], [{ by: "worth_usd", dir: "desc" }]), details([]), watch("Monday")] }),
  },
  supplier_rises: {
    problem: "prices and margin", means: "Items whose cost on your supplier bills rose over the last few months.",
    says: ["Which suppliers went up on me, and on what?"],
    inputs: { pct: I("number", "only rises over this percent", { default: 1, min: 0, max: 1000, part: true }), supplier: I("text", "a supplier") },
    said: ({ pct = 1, supplier = null }) => `items whose cost on ${supplier ? `${supplier}'s` : "your supplier"} bills rose ${pct > 1 ? `more than ${pct}% ` : ""}over the last few months, what you have paid the most extra for since first`,
    // what was paid, and since when: never the new price on a year's units, most of which were bought at the old one
    row: (v, end) => `${E(v.cost_then)} then, ${E(v.cost_now)} now (up ${R(v.rise_pct)}).${v.paid_more_usd >= 1 ? ` You've paid ${U(v.paid_more_usd)} more for it since ${D(dayBefore(end, v.went_up_days_ago), end)}.` : ""}`,
    needs: (i) => (i.bills?.length ? null : "your supplier bills"),
    build: ({ pct = 1, supplier = null }) => ({ name: "Suppliers that went up", of: "item", where: [...(supplier ? [P("supplier", "=", supplier)] : []), P("rise_pct", ">", pct), P("cost_now", ">", 0), P("cost_unsure", "=", 0), P("went_up_days_ago", ">=", AHEAD)], filters: ["supplier"], // a rebate line costs less than nothing
      // now is what the last bill says: an average over the weeks a cost changed in is a cost no bill ever had
      blocks: [C("now", "cost_now", { property: "last_cost_usd" }, "$"), ...billedThen, unsure,
        C("rise", "rise_pct", { op: "pct", a: { property: "cost_now" }, b: { property: "cost_then" } }, "%"),
        C("up", "went_up_days_ago", { max: { path: ["bill_item"], property: "days_ago", where: [P("days_ago", "<", { outer: "cost_then_days_ago" }), P("unit_cost_usd", ">", { outer: "cost_then" }), ...theirs.slice(0, 2)] } }, "days"),
        C("cost", "at_its_cost_usd", { op: "*", a: { property: "unit_cost_usd" }, b: { property: "qty" } }, "$", "supplier_bill"),
        C("units", "bought_since", sinceRise("qty"), "units"), C("paid", "paid_since_usd", sinceRise("at_its_cost_usd"), "$"),
        C("more", "paid_more_usd", { op: "-", a: { property: "paid_since_usd" }, b: { op: "*", a: { property: "cost_then" }, b: { property: "bought_since" } } }, "$"),
        { id: "bar", block: "bar", x: "supplier", measure: { op: "count" } },
        table(["supplier", "item", "cost_then", "cost_now", "rise_pct", "paid_more_usd", "went_up_days_ago"], [{ by: "paid_more_usd", dir: "desc" }]), watch("Monday")] }),
  },
  cost_up_price_not: {
    problem: "prices and margin", means: "Items whose supplier cost rose while their price did not keep up, and what that comes to in a year.",
    says: ["Our costs went up and nobody changed the prices", "what did we forget to raise after the supplier went up"],
    inputs: {},
    said: () => "items whose supplier cost rose over the last few months and whose price hasn't kept up, the most money in a year first",
    row: (v) => `Costs ${E(v.cost_now)}, was ${E(v.cost_then)}. You sell it at ${E(v.last_price_usd)}.${v.short_a_year_usd >= 1 ? ` About ${U(v.short_a_year_usd)} a year if the price stays there.` : ""}`,
    needs: (i) => (i.bills?.length ? null : "your supplier bills"),
    // what it costs is only the part of the rise the price did not take up
    build: () => ({ name: "Cost went up more than price", of: "item", where: [P("rise_pct", ">", 1), P("short_each", ">", 0), P("sold_in_a_year", ">", 0), P("short_a_year_usd", ">=", 1), P("new_price_lines", "<", 2), P("cost_unsure", "=", 0)], filters: ["supplier"],
      blocks: [C("cn", "cost_now", { property: "last_cost_usd" }, "$"), ...billedThen, unsure,
        C("pt", "price_then", { median: { path: ["line_item"], property: "unit_price_usd", where: [P("date", ">=", ago(150)), P("date", "<", ago(90)), P("unit_price_usd", ">", 0)] } }, "$"),
        // a price put up this week is not yet what most of them last paid: lines above it lately, that were not there before, say it has moved
        C("np", "new_price_lines", { op: "-", a: { count: { path: ["line_item"], where: [P("date", ">=", inLast(21)), P("unit_price_usd", ">", { outer: "last_price_usd" })] } }, b: { count: { path: ["line_item"], where: [P("date", "<", inLast(21)), P("date", ">=", inLast(63)), P("unit_price_usd", ">", { outer: "last_price_usd" })] } } }, "count"),
        C("rise", "rise_pct", pctOf("cost_now", "cost_then"), "%"), C("dp", "price_up_each", less("last_price_usd", "price_then"), "$"),
        C("short", "short_each", { op: "-", a: less("cost_now", "cost_then"), b: { property: "price_up_each" } }, "$"),
        C("units", "sold_in_a_year", { sum: { path: ["line_item"], property: "qty", where: [P("date", ">=", inLast(365))] } }, "units"),
        C("year", "short_a_year_usd", { op: "*", a: { property: "short_each" }, b: { property: "sold_in_a_year" } }, "$"),
        table(["item", "supplier", "cost_then", "cost_now", "last_price_usd", "price_up_each", "short_a_year_usd"], [{ by: "short_a_year_usd", dir: "desc" }]), details(["add_note"]), watch("Monday")] }),
  },
  never_arrived: {
    problem: "suppliers", means: "Purchase order lines not in yet, past what that supplier usually takes.",
    says: ["Stuff we ordered never shows up and nobody notices", "which supplier orders are overdue"],
    inputs: { days: I("number", "days past the supplier's usual", { default: 7, min: 0 }) },
    said: ({ days = 7 }) => `what you ordered and hasn't come, more than ${N(days, "day")} past what that supplier usually takes`,
    row: (v, end) => `${N(v.qty, "unit")} ordered ${D(v.ordered, end)}. They usually take ${N(v.usual_days, "day")}, so it is ${N(v.days_over, "day")} over.`,
    needs: (i) => (i.pos?.length ? null : "your purchase orders"),
    build: ({ days = 7 }) => ({ name: "Ordered and never came", of: "purchase_order", where: [P("open", "=", true), P("days_over", ">", days), P("days_out", "<=", 365)], filters: ["supplier"],
      blocks: [C("out", "days_out", { days_since: { property: "ordered" } }, "days"), C("usual", "usual_days", { median: { path: ["ordered_from", "ordered_from"], property: "lead_days" } }, "days"), C("over", "days_over", less("days_out", "usual_days"), "days"),
        table(["po", "supplier", "item", "qty", "ordered", "usual_days", "days_over"], [{ by: "days_over", dir: "desc" }]), details(["add_note"]), watch("every day")] }),
  },
  billed_twice: {
    problem: "suppliers", means: "Bill lines entered more than once in the last 60 days.",
    says: ["We paid the same bill twice last year", "catch it when a bill gets entered two times"],
    inputs: {},
    said: () => "supplier bill lines that are in your books more than once, from the last 60 days",
    row: (v, end) => `Bill ${v.bill} of ${D(v.date, end)}, ${U(v.amount_usd)}: in your books ${v.times_entered === 2 ? "twice" : `${v.times_entered} times`}.`,
    needs: (i) => (i.bills?.length ? null : "your supplier bills"),
    build: () => ({ name: "Billed twice", of: "supplier_bill", where: [P("credit", "=", false), P("amount_usd", ">", 0), P("date", ">=", inLast(60)), P("times_entered", ">=", 2)], filters: ["supplier"],
      blocks: [C("n", "times_entered", { count: { path: ["sent", "sent"], where: [P("bill", "=", { outer: "bill" }), P("item", "=", { outer: "item" }), P("amount_usd", "=", { outer: "amount_usd" }), P("date", "=", { outer: "date" })] } }, "count"),
        table(["bill", "supplier", "item", "date", "amount_usd", "times_entered"], [{ by: "amount_usd", dir: "desc" }]), details(["add_note"]), watch("every day")] }),
  },
  price_slips: {
    problem: "prices and margin", means: "Prices charged lately, far from what that customer paid before.",
    says: ["Somebody typed the wrong price and it went out", "catch a price that's way off before it goes out"],
    inputs: {},
    said: () => "prices charged in the last 28 days that are far from what the same customer paid before",
    row: (v, end) => `Charged ${E(v.unit_price_usd)} from ${D(v.from, end)}. They usually pay ${E(v.usual_usd)}.`,
    build: () => ({ name: "Charged far from their usual price", of: "price", where: [P("from", ">=", inLast(28)), P("times_before", ">=", 2)], any: [P("off_pct", "<", -40), P("off_pct", ">", 65)], filters: ["account"],
      // what they usually pay is the last price they paid twice or more before this one: a price of theirs, never the middle of two
      blocks: [C("ago", "paid_days_ago", { days_since: { property: "to" } }, "days"),
        C("n", "times_before", { max: { path: ["pays", "pays"], property: "times", where: BEFORE } }, "count"),
        C("last", "usual_days_ago", { min: { path: ["pays", "pays"], property: "paid_days_ago", where: [...BEFORE, P("times", ">=", 2)] } }, "days"),
        C("u", "usual_usd", { min: { path: ["pays", "pays"], property: "unit_price_usd", where: [...BEFORE, P("times", ">=", 2), P("paid_days_ago", "=", { outer: "usual_days_ago" })] } }, "$"),
        C("o", "off_pct", pctOf("unit_price_usd", "usual_usd"), "%"),
        table(["account", "item", "unit_price_usd", "usual_usd", "off_pct", "from"], [{ by: "from", dir: "desc" }]), details([]), watch("every day")] }),
  },
  running_low: {
    problem: "stock", means: "Items about to run out at the rate they go; with materials, only what goes into what you make.",
    says: ["Tell me what's about to run out", "Warn me before a material runs short"],
    inputs: { materials: I("yes/no", "only materials", { default: false }) },
    said: ({ materials = false }) => (materials ? "materials about to run short at the pace you use them" : "items about to run out at the pace they go"),
    row: (v) => `${N(v.on_hand, "unit")} on hand, about ${N(v.a_week, "unit")} a week: ${N(v.days_left, "day")} left. An estimate, at its recent pace.`,
    needs: (i, { materials } = {}) => (!i.sheet?.length ? (materials ? "a stock count of your materials" : "a stock count") : materials ? madeOf(i) : null),
    build: ({ materials = false }) => ({ name: materials ? "Materials about to run short" : "About to run out", of: "stock",
      where: [P("running_low", "=", true), ...(materials ? [P("used_in", ">", 0)] : [])],
      blocks: [...(materials ? [C("used", "used_in", { count: { path: ["stocked", "material_item"] } }, "count")] : []),
        table(["item", "on_hand", "a_week", "days_left", ...(AMOUNTS.on ? ["order_qty"] : [])], [{ by: "days_left", dir: "asc" }]), details(["add_note"]), watch("Monday")] }),
  },
  never_bought: {
    problem: "selling more", means: "Customers still buying who have never bought one item; with kind, only customers of that kind.",
    says: ["Every machine shop I sell to uses carbide inserts. Which ones aren't buying them from me?"],
    inputs: { item: I("text", "the item, by its code", { required: true }), kind: I("text", "only customers of this kind") },
    said: ({ kind }, item) => `${kind ? `customers of the kind "${kind}"` : "customers"} that ordered in the last 90 days and have never bought ${item}`,
    row: (v, end) => `Never bought it. ${U(v.spend_usd)} with you so far, last order ${D(v.last_order, end)}.`,
    build: ({ item, kind }) => ({ name: "Not buying it from you", of: "customer", where: [...kindWhere(kind), P("times_bought", "=", 0), P("days_since_order", "<", 90)],
      blocks: [C("times", "times_bought", orders(item), "count"), table(["account", "kind", "spend_usd", "last_order"], [{ by: "spend_usd", dir: "desc" }]), details(["draft_note"]), watch("Monday")] }),
  },
  biggest: {
    problem: "reports", means: "The biggest customers of the last so many days, each set beside the same days before.",
    says: ["Who are my twenty biggest accounts this quarter, and is each one up or down?"],
    inputs: { days: I("number", "days in the period", { default: 90 }), top: I("number", "how many", { default: 20, max: 200 }) },
    said: ({ days = 90, top = 20 }) => `your ${top} biggest customers of the last ${N(days, "day")}, each beside the ${N(days, "day")} before where your invoices go back that far`,
    row: (v) => `${U(v.period_usd)}${!("before_usd" in v) ? "" : v.before_usd == null ? ", with nothing in the days before" : `, against ${U(v.before_usd)} before (${v.change_pct > 0 ? "+" : ""}${R(v.change_pct)})`}.`,
    // a file that starts part way through the days before would show everybody as having grown
    fit: (first, end, { days = 90 }) => (first > dayBefore(end, days * 2 - 7) ? { alone: true } : {}),
    build: ({ days = 90, top = 20, alone = false }) => ({ name: "Biggest customers", of: "customer", where: [P("period_usd", ">", 0), P("rank", "<=", top)],
      blocks: [C("p", "period_usd", { sum: { path: ["places"], property: "total_usd", where: [P("date", ">=", inLast(days))] } }, "$"),
        { block: "calculation", id: "r", name: "rank", rank: { by: "period_usd" } },
        ...(alone ? [] : [C("pb", "before_usd", { sum: { path: ["places"], property: "total_usd", where: [P("date", ">=", inLast(days * 2)), P("date", "<", inLast(days))] } }, "$"),
          C("ch", "change_pct", { op: "pct", a: { property: "period_usd" }, b: { property: "before_usd" } }, "%")]),
        table(["account", "period_usd", ...(alone ? [] : ["before_usd", "change_pct"])], [{ by: "period_usd", dir: "desc" }], Math.min(top, 50)), details(["add_note"]), watch("Monday")] }),
  },
  quotes: {
    problem: "reports", means: "The quotes you gave, and which became orders.",
    says: ["I send quotes out of Word and never find out which ones turned into orders."],
    inputs: {},
    said: () => "the quotes you gave, and which became orders",
    row: (v, end) => `${U(v.total_usd)}, given ${D(v.date, end)}: ${v.status ?? "open"}${v.order ? `, order ${v.order}` : ""}.`,
    needs: (i) => (i.setup?.entered?.quote?.length ? null : "a quote logged on a customer's page in Your business"),
    build: () => ({ name: "Quotes and what they became", of: "quote", filters: ["status", "account"],
      blocks: [{ id: "figs", block: "figures", figures: [{ label: "Open", measure: { op: "count" }, where: [P("status", "=", "open")] }, { label: "Won", measure: { op: "sum", property: "total_usd" }, where: [P("status", "=", "won")] }] },
        { id: "split", block: "pie", by: "status" }, table(["quote", "account", "date", "total_usd", "status", "order"], [{ by: "date", dir: "desc" }]), details(["mark_quote"]), { id: "add", block: "form", action: "mark_quote" }] }),
  },
  margin_fell: {
    problem: "prices and margin", means: "What you make whose margin fell since its materials went up: price less materials, now and some months back.",
    says: ["Resin went up twice this year and our prices didn't move. Which products am I making less on now?"],
    inputs: { days: I("number", "how far back to compare", { default: 180, min: 31 }) },
    said: ({ days = 180 }) => `products whose margin over their materials fell in the last ${N(days, "day")}`,
    row: (v) => `Sells at ${E(v.price_now)}, materials ${E(v.made_now)}: margin ${R(v.margin_now)}, from ${R(v.margin_then)}.`,
    needs: (i) => (!i.bills?.length ? "your supplier bills" : madeOf(i)),
    build: ({ days = 180 }) => ({ name: "Making less on since materials went up", of: "item", where: [P("materials", ">", 0), P("margin_change", "<", -1)],
      blocks: [
        C("mn", "cost_now", avgOf(["material_item", "bill_item"], "unit_cost_usd", inLast(30)), "$", "material"),
        C("mt", "cost_then", avgOf(["material_item", "bill_item"], "unit_cost_usd", ago(days + 30), ago(days - 30)), "$", "material"),
        C("ln", "line_now", { op: "*", a: { property: "qty_per" }, b: { property: "cost_now" } }, "$", "material"),
        C("lt", "line_then", { op: "*", a: { property: "qty_per" }, b: { property: "cost_then" } }, "$", "material"),
        C("n", "materials", { count: { path: ["made_of"] } }, "count"),
        C("cn", "made_now", { sum: { path: ["made_of"], property: "line_now" } }, "$"),
        C("ct", "made_then", { sum: { path: ["made_of"], property: "line_then" } }, "$"),
        C("pn", "price_now", avgOf(["line_item"], "unit_price_usd", inLast(30)), "$"),
        C("pt", "price_then", avgOf(["line_item"], "unit_price_usd", ago(days + 30), ago(days - 30)), "$"),
        C("gn", "margin_now", margin("price_now", "made_now"), "%"),
        C("gt", "margin_then", margin("price_then", "made_then"), "%"),
        C("gc", "margin_change", { op: "-", a: { property: "margin_now" }, b: { property: "margin_then" } }, "%"),
        table(["item", "price_now", "made_now", "margin_then", "margin_now", "margin_change"], [{ by: "margin_change", dir: "asc" }]), details(["add_note"]), watch("Monday")] }),
  },
  slow_payers: {
    problem: "cash", means: "Customers who take longer than a number of days to pay.",
    says: ["Two of my big accounts stretch me to sixty days. Who's paying late?"],
    inputs: { days: I("number", "days to pay", { default: 45 }) },
    said: ({ days = 45 }) => `customers that take over ${N(days, "day")} to pay`,
    row: (v) => `Pays in about ${N(Math.round(v.days_to_pay), "day")}${v.terms_days != null ? ` on ${v.terms_days}-day terms` : ""}.${v.open_usd ? ` ${U(v.open_usd)} open now.` : ""}`,
    needs: (i) => dated(i, "paid", "an invoice export with paid dates"),
    build: ({ days = 45 }) => ({ name: "Paying late", of: "customer", where: [P("days_to_pay", ">", days)],
      blocks: [{ id: "figs", block: "figures", figures: [{ label: "Open with them", measure: { op: "sum", property: "open_usd" } }] }, table(["account", "days_to_pay", "terms_days", "open_usd"], [{ by: "days_to_pay", dir: "desc" }]), details(["draft_note", "edit"]), watch("Monday")] }),
  },
  ordering_less: {
    problem: "keeping customers", means: "Your top customers whose last weeks came to under half their usual.",
    says: ["Tell me when one of my top accounts orders half what they normally do."],
    inputs: { top: I("number", "how many top customers", { default: 15, max: 200 }), weeks: I("number", "weeks to look at", { default: 12, max: 26 }), pct: I("number", "the drop, as a negative percent", { default: -50, min: -100, max: -1, part: true }) },
    said: ({ top = 15, weeks = 12, pct = -50 }) => `your top ${top} customers whose last ${weeks} weeks came to ${-pct}% or more under their usual, the most money lost first`,
    row: (v) => `${U(v.recent_usd ?? 0)} lately, against a usual ${U(v.usual_usd)} (${R(v.change_pct)}).`,
    build: ({ top = 15, weeks = 12, pct = -50 }) => ({ name: "Top customers ordering less", of: "customer", where: [P("rank", "<=", top), P("change_pct", "<", pct)],
      // top by the year before the weeks looked at: an account gone two years is not a top account, whatever it once spent
      blocks: [C("n", "recent_usd", { sum: { path: ["places"], property: "total_usd", where: [P("date", ">=", inLast(weeks * 7))] } }, "$"),
        C("u", "usual_usd", { op: "/", a: { sum: { path: ["places"], property: "total_usd", where: [P("date", ">=", inLast(364)), P("date", "<", inLast(weeks * 7))] } }, b: { number: (364 - weeks * 7) / (weeks * 7) } }, "$"),
        { block: "calculation", id: "r", name: "rank", rank: { by: "usual_usd" } },
        C("c", "change_pct", { op: "pct", a: { op: "or", a: { property: "recent_usd" }, b: { number: 0 } }, b: { property: "usual_usd" } }, "%"),
        C("gone", "down_usd", { op: "-", a: { property: "usual_usd" }, b: { op: "or", a: { property: "recent_usd" }, b: { number: 0 } } }, "$"),
        table(["account", "rank", "recent_usd", "usual_usd", "change_pct", "down_usd"], [{ by: "down_usd", dir: "desc" }]), details(["draft_note"]), watch("Monday", "draft_note")] }),
  },
  month_by_month: {
    problem: "reports", means: "What you sold month by month, a row for each customer or each item, with the totals.",
    says: ["Every month I build a spreadsheet of what each customer bought", "sales by item by month"],
    inputs: { by: I("text", "a row for each customer, or each item", { default: "customer", choices: ["customer", "item"] }) },
    said: ({ by = "customer" }) => `what each ${by} ${by === "item" ? "sold" : "bought"}, month by month, with the totals`,
    build: ({ by = "customer" }) => { const row = by === "item" ? "item" : "account"; return { name: `Sales by ${by}, month by month`, of: "order_line", filters: [row],
      blocks: [{ id: "grid", block: "pivot", rows: [row], column: { property: "date", bucket: "month" }, measures: [{ op: "sum", property: "amount_usd" }], limit: 50 },
        table(["date", "account", "item", "qty", "amount_usd"], [{ by: "date", dir: "desc" }])] }; },
  },
  opened: {
    problem: "reports", means: "Customers whose first order came in the last so many days, and how often they have ordered since.",
    says: ["Which accounts did we open this year, and have they reordered?"],
    inputs: { days: I("number", "days back", { default: 365 }) },
    said: ({ days = 365 }) => `customers whose first order came in the last ${N(days, "day")} and at least ${SETTLED} days after your invoices start, the ones who ordered least first`,
    row: (v, end) => `First order ${D(v.first_order, end)}; ${N(v.orders, "order")} since the start, ${U(v.spend_usd)} in all${off(v)}.`,
    // a customer on the first pages of a file may have bought for years before it
    needs: (i) => { const [first, end] = spanOf(i); return first && first > dayBefore(end, SETTLED + 30) ? `invoices that go back more than ${SETTLED + 30} days` : null; },
    fit: (first, end, { days = 365 }) => { const settled = dayBefore(first, -SETTLED); return settled > dayBefore(end, days) ? { since: settled } : {}; },
    build: ({ days = 365, since = null }) => ({ name: "Opened this year", of: "customer", where: [P("first_order", ">=", since ?? inLast(days))],
      blocks: [{ id: "figs", block: "figures", figures: [{ label: "Opened", measure: { op: "count" } }, { label: "Ordered once only", measure: { op: "count" }, where: [P("orders", "=", 1)] }] },
        table(["account", "first_order", "orders", "spend_usd"], [{ by: "orders", dir: "asc" }, { by: "spend_usd", dir: "desc" }]), details(["draft_note"]), watch("Monday")] }),
  },
};

/** A recipe with the owner's inputs, built and checked: { tool } or { say }. */
export function recipe(id, inputs = {}, { files = null } = {}) {
  const r = Object.hasOwn(RECIPES, id) ? RECIPES[id] : null;
  if (!r) return { say: `There is no recipe "${String(id).slice(0, 40)}". The recipes: ${Object.keys(RECIPES).join(", ")}.` };
  for (const [k, spec] of Object.entries(r.inputs)) {
    const v = inputs[k];
    if ((v == null || v === "") && spec.required) return { say: `${id} needs ${k}: ${spec.means}.` };
    if (v != null && spec.choices && !spec.choices.includes(v)) return { say: `${k} is one of ${spec.choices.join(", ")}.` };
    if (v != null && spec.type === "number" && !Number.isFinite(v)) return { say: `${k} is a number.` };
    const { min = 1, max = 3650 } = spec;
    if (v != null && v !== "" && spec.type === "number" && (v < min || v > max || (!spec.part && !Number.isInteger(v)))) return { say: `${k} is a ${spec.part ? "number" : "whole number"} from ${min} to ${max}.` };
  }
  const unknown = Object.keys(inputs).filter((k) => !Object.hasOwn(r.inputs, k));
  if (unknown.length) return { say: `${id} takes ${Object.keys(r.inputs).join(", ") || "nothing"}; not ${unknown.join(", ")}.` };
  // an input left empty takes its default
  const given = Object.fromEntries(Object.entries(inputs).filter(([, v]) => v != null && v !== "")), [first, end] = r.fit && files ? spanOf(files) : [];
  const got = checkTool(r.build({ ...given, ...(first ? r.fit(first, end, given) : {}) }));
  return got;
}
