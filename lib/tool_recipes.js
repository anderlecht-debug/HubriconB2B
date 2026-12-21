/**
 * The recipe book: tools on the ontology that were each put to an owner's gap and measured against what was true
 * (scripts/trial/ontology_bench.mjs, docs/build/ONTOLOGY.md, "Measured"). Hubris's builder starts from the one that
 * fits what the owner said and fills its few inputs (an item, a kind of customer, a number of days) instead of writing
 * a tool from nothing; what it builds is still a tool spec, checked by checkTool, never code. A recipe is written for
 * no one business: every input is a name or a number the owner's own words or files supply.
 *
 *   RECIPES[id]         { problem, means, says: [what an owner says], inputs: { name: { type, means, required?,
 *                       default? } }, build(inputs) -> a tool spec }
 *   recipe(id, inputs)  { tool } (checked) or { say }
 *
 * Pure: no clock, no storage, no network.
 */
import { checkTool } from "./tool.js";

const P = (property, op, value) => ({ property, op, value });
const C = (id, name, formula, unit = null, of = undefined) => ({ block: "calculation", id, name, formula, ...(unit ? { unit } : {}), ...(of ? { of } : {}) });
const table = (show, sort, limit = 20) => ({ id: "rows", block: "table", show, sort, limit });
const details = (actions) => ({ id: "one", block: "details", actions });
const watch = (days = "every day", then) => ({ id: "watch", block: "check", days, ...(then ? { then } : {}) });
const lines = (item) => ({ path: ["places", "has_line"], where: [P("code", "=", item)] });
const avgOf = (path, property, from, to) => ({ avg: { path, property, where: [P("date", ">=", from), ...(to ? [P("date", "<", to)] : [])] } });
const margin = (price, cost) => ({ op: "*", a: { op: "/", a: { op: "-", a: { property: price }, b: { property: cost } }, b: { property: price } }, b: { number: 100 } });
const ago = (n) => `${n} days ago`;
const I = (type, means, extra = {}) => ({ type, means, ...extra });
/** The most anyone paid for the item on the last day this price was paid: a price left behind, not one not yet reordered. */
const behindList = [
  C("list", "list_usd", { max: { path: ["price_item", "price_item"], property: "unit_price_usd", where: [P("from", "<=", { outer: "to" }), P("to", ">=", { outer: "to" })] } }, "$"),
  C("behind", "behind_pct", { op: "pct", a: { property: "unit_price_usd" }, b: { property: "list_usd" } }, "%"),
];
const kindWhere = (kind) => (kind ? [P("kind", "=", kind)] : []);

export const RECIPES = {
  gone_quiet: {
    problem: "keeping customers", means: "Customers past their usual order by more than a number of days.",
    says: ["I keep a spreadsheet of who hasn't ordered lately", "who has stopped buying"],
    inputs: { days: I("number", "days past their usual order", { default: 7 }) },
    build: ({ days = 7 }) => ({ name: "Hasn't ordered lately", of: "customer", where: [P("days_past_usual", ">", days), P("gap_this_long_pct", "<", 5)], filters: ["kind"],
      blocks: [{ id: "figs", block: "figures", figures: [{ label: "Past their usual", measure: { op: "count" } }, { label: "Their usual month", measure: { op: "sum", property: "usual_4_weeks_usd" } }] },
        table(["account", "last_order", "days_past_usual", "usual_4_weeks_usd"], [{ by: "days_past_usual", dir: "desc" }]), details(["draft_note", "add_note"]), watch("every day", "draft_note")] }),
  },
  item_lapsed: {
    problem: "keeping customers", means: "Customers who bought one item at least twice and have not for longer than a number of days.",
    says: ["Tell me when a shop stops buying cutting fluid", "which fabricators have gone quiet on zinc primer"],
    inputs: { item: I("text", "the item, by its code", { required: true }), days: I("number", "days since they last bought it", { required: true }), kind: I("text", "only customers of this kind") },
    build: ({ item, days, kind }) => ({ name: "Gone quiet on an item", of: "customer", where: [...kindWhere(kind), P("times_bought", ">=", 2), P("days_since_item", ">", days)],
      blocks: [C("times", "times_bought", { count: lines(item) }, "count"), C("last", "days_since_item", { days_since: { max: { ...lines(item), property: "date" } } }, "days"),
        table(["account", "days_since_item", "times_bought"], [{ by: "days_since_item", dir: "asc" }]), details(["draft_note", "add_note"]), watch("every day", "draft_note")] }),
  },
  late_invoices: {
    problem: "cash", means: "Open invoices past their due day, the latest first.",
    says: ["I chase late invoices by phone on Fridays"],
    inputs: { days: I("text", "the day it shows on Today", { default: "Friday" }) },
    build: ({ days = "Friday" }) => ({ name: "Late invoices", of: "order", where: [P("open", "=", true), P("days_past_due", ">", 0)], filters: ["account"],
      blocks: [{ id: "figs", block: "figures", figures: [{ label: "Owed and late", measure: { op: "sum", property: "total_usd" } }, { label: "Invoices", measure: { op: "count" } }] },
        table(["order", "account", "total_usd", "due", "days_past_due"], [{ by: "days_past_due", dir: "desc" }]), details(["add_note"]), watch(days)] }),
  },
  prices_behind: {
    problem: "prices and margin", means: "Prices a customer still pays below what others paid on the same day; with mistakes_only, less the ones agreed.",
    says: ["the contract prices live in my head", "nobody knows which customer is on which year's sheet"],
    inputs: { mistakes_only: I("yes/no", "leave out prices agreed with the customer", { default: true }) },
    build: ({ mistakes_only = true }) => ({ name: mistakes_only ? "Prices left behind by mistake" : "Prices behind the list", of: "price",
      where: [P("current", "=", true), P("behind_pct", "<", -1), ...(mistakes_only ? [P("agreed", "=", 0)] : [])], filters: ["account", "item"],
      blocks: [...behindList, ...(mistakes_only ? [C("agreed", "agreed", { count: { path: ["agreed_for"] } }, "count")] : []),
        table(["account", "item", "unit_price_usd", "list_usd", "behind_pct", "to"], [{ by: "behind_pct", dir: "asc" }]), details([]), watch("Monday")] }),
  },
  supplier_rises: {
    problem: "prices and margin", means: "Items whose cost on your supplier bills rose over the last few months, and by how much.",
    says: ["Which suppliers went up on me, and on what?"],
    inputs: {},
    build: () => ({ name: "Suppliers that went up", of: "item", where: [P("rise_pct", ">", 1)], filters: ["supplier"],
      blocks: [C("now", "cost_now", avgOf(["bill_item"], "unit_cost_usd", ago(30)), "$"), C("then", "cost_then", avgOf(["bill_item"], "unit_cost_usd", ago(150), ago(90)), "$"),
        C("rise", "rise_pct", { op: "pct", a: { property: "cost_now" }, b: { property: "cost_then" } }, "%"),
        { id: "bar", block: "bar", x: "supplier", measure: { op: "count" } },
        table(["supplier", "item", "cost_then", "cost_now", "rise_pct"], [{ by: "rise_pct", dir: "desc" }]), watch("Monday")] }),
  },
  running_low: {
    problem: "stock", means: "Items about to run out at the rate they go; with materials, only what goes into what you make.",
    says: ["Tell me what's about to run out", "Warn me before a material runs short"],
    inputs: { materials: I("yes/no", "only materials", { default: false }) },
    build: ({ materials = false }) => ({ name: materials ? "Materials about to run short" : "About to run out", of: "stock",
      where: [P("running_low", "=", true), ...(materials ? [P("used_in", ">", 0)] : [])],
      blocks: [...(materials ? [C("used", "used_in", { count: { path: ["stocked", "material_item"] } }, "count")] : []),
        table(["item", "on_hand", "a_week", "days_left"], [{ by: "days_left", dir: "asc" }]), details(["add_note"]), watch("Monday")] }),
  },
  never_bought: {
    problem: "selling more", means: "Customers still buying who have never bought one item; with kind, only customers of that kind.",
    says: ["Every machine shop I sell to uses carbide inserts. Which ones aren't buying them from me?"],
    inputs: { item: I("text", "the item, by its code", { required: true }), kind: I("text", "only customers of this kind") },
    build: ({ item, kind }) => ({ name: "Not buying it from you", of: "customer", where: [...kindWhere(kind), P("times_bought", "=", 0), P("days_since_order", "<=", 90)],
      blocks: [C("times", "times_bought", { count: lines(item) }, "count"), table(["account", "kind", "spend_usd", "last_order"], [{ by: "spend_usd", dir: "desc" }]), details(["draft_note"]), watch("Monday")] }),
  },
  biggest: {
    problem: "reports", means: "The biggest customers of the last so many days, each set beside the same days before.",
    says: ["Who are my twenty biggest accounts this quarter, and is each one up or down?"],
    inputs: { days: I("number", "days in the period", { default: 90 }), top: I("number", "how many", { default: 20 }) },
    build: ({ days = 90, top = 20 }) => ({ name: "Biggest customers", of: "customer", where: [P("period_usd", ">", 0)],
      blocks: [C("p", "period_usd", { sum: { path: ["places"], property: "total_usd", where: [P("date", ">=", ago(days))] } }, "$"),
        C("pb", "before_usd", { sum: { path: ["places"], property: "total_usd", where: [P("date", ">=", ago(days * 2)), P("date", "<", ago(days))] } }, "$"),
        C("ch", "change_pct", { op: "or", a: { op: "pct", a: { property: "period_usd" }, b: { property: "before_usd" } }, b: { number: 100 } }, "%"),
        table(["account", "period_usd", "before_usd", "change_pct"], [{ by: "period_usd", dir: "desc" }], Math.min(top, 50)), details(["add_note"]), watch("Monday")] }),
  },
  quotes: {
    problem: "reports", means: "The quotes you gave, and which became orders.",
    says: ["I send quotes out of Word and never find out which ones turned into orders."],
    inputs: {},
    build: () => ({ name: "Quotes and what they became", of: "quote", filters: ["status", "account"],
      blocks: [{ id: "figs", block: "figures", figures: [{ label: "Open", measure: { op: "count" }, where: [P("status", "=", "open")] }, { label: "Won", measure: { op: "sum", property: "total_usd" }, where: [P("status", "=", "won")] }] },
        { id: "split", block: "pie", by: "status" }, table(["quote", "account", "date", "total_usd", "status", "order"], [{ by: "date", dir: "desc" }]), details(["mark_quote"]), { id: "add", block: "form", action: "mark_quote" }] }),
  },
  margin_fell: {
    problem: "prices and margin", means: "What you make whose margin fell since its materials went up: price less materials, now and some months back.",
    says: ["Resin went up twice this year and our prices didn't move. Which products am I making less on now?"],
    inputs: { days: I("number", "how far back to compare", { default: 180 }) },
    build: ({ days = 180 }) => ({ name: "Making less on since materials went up", of: "item", where: [P("materials", ">", 0), P("margin_change", "<", -1)],
      blocks: [
        C("mn", "cost_now", avgOf(["material_item", "bill_item"], "unit_cost_usd", ago(30)), "$", "material"),
        C("mt", "cost_then", avgOf(["material_item", "bill_item"], "unit_cost_usd", ago(days + 30), ago(days - 30)), "$", "material"),
        C("ln", "line_now", { op: "*", a: { property: "qty_per" }, b: { property: "cost_now" } }, "$", "material"),
        C("lt", "line_then", { op: "*", a: { property: "qty_per" }, b: { property: "cost_then" } }, "$", "material"),
        C("n", "materials", { count: { path: ["made_of"] } }, "count"),
        C("cn", "made_now", { sum: { path: ["made_of"], property: "line_now" } }, "$"),
        C("ct", "made_then", { sum: { path: ["made_of"], property: "line_then" } }, "$"),
        C("pn", "price_now", avgOf(["line_item"], "unit_price_usd", ago(30)), "$"),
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
    build: ({ days = 45 }) => ({ name: "Paying late", of: "customer", where: [P("days_to_pay", ">", days)],
      blocks: [{ id: "figs", block: "figures", figures: [{ label: "Open with them", measure: { op: "sum", property: "open_usd" } }] }, table(["account", "days_to_pay", "terms_days", "open_usd"], [{ by: "days_to_pay", dir: "desc" }]), details(["draft_note", "edit"]), watch("Monday")] }),
  },
  ordering_less: {
    problem: "keeping customers", means: "Your top customers whose last weeks came to under half their usual.",
    says: ["Tell me when one of my top accounts orders half what they normally do."],
    inputs: { top: I("number", "how many top customers", { default: 15 }), weeks: I("number", "weeks to look at", { default: 12 }), pct: I("number", "the drop, as a negative percent", { default: -50 }) },
    build: ({ top = 15, weeks = 12, pct = -50 }) => ({ name: "Top customers ordering less", of: "customer", where: [P("rank", "<=", top), P("change_pct", "<", pct)],
      // top by the year before the weeks looked at: an account gone two years is not a top account, whatever it once spent
      blocks: [C("n", "recent_usd", { sum: { path: ["places"], property: "total_usd", where: [P("date", ">=", ago(weeks * 7))] } }, "$"),
        C("u", "usual_usd", { op: "/", a: { sum: { path: ["places"], property: "total_usd", where: [P("date", ">=", ago(364)), P("date", "<", ago(weeks * 7))] } }, b: { number: (364 - weeks * 7) / (weeks * 7) } }, "$"),
        { block: "calculation", id: "r", name: "rank", rank: { by: "usual_usd" } },
        C("c", "change_pct", { op: "pct", a: { op: "or", a: { property: "recent_usd" }, b: { number: 0 } }, b: { property: "usual_usd" } }, "%"),
        table(["account", "rank", "recent_usd", "usual_usd", "change_pct"], [{ by: "change_pct", dir: "asc" }]), details(["draft_note"]), watch("Monday", "draft_note")] }),
  },
  month_by_month: {
    problem: "reports", means: "What you sold month by month, a row for each customer or each item, with the totals.",
    says: ["Every month I build a spreadsheet of what each customer bought", "sales by item by month"],
    inputs: { by: I("text", "a row for each customer, or each item", { default: "customer", choices: ["customer", "item"] }) },
    build: ({ by = "customer" }) => { const row = by === "item" ? "item" : "account"; return { name: `Sales by ${by}, month by month`, of: "order_line", filters: [row],
      blocks: [{ id: "grid", block: "pivot", rows: [row], column: { property: "date", bucket: "month" }, measures: [{ op: "sum", property: "amount_usd" }], limit: 50 },
        table(["date", "account", "item", "qty", "amount_usd"], [{ by: "date", dir: "desc" }])] }; },
  },
  opened: {
    problem: "reports", means: "Customers whose first order came in the last so many days, and how often they have ordered since.",
    says: ["Which accounts did we open this year, and have they reordered?"],
    inputs: { days: I("number", "days back", { default: 365 }) },
    build: ({ days = 365 }) => ({ name: "Opened this year", of: "customer", where: [P("first_order", ">=", ago(days))],
      blocks: [{ id: "figs", block: "figures", figures: [{ label: "Opened", measure: { op: "count" } }, { label: "Ordered once only", measure: { op: "count" }, where: [P("orders", "=", 1)] }] },
        table(["account", "first_order", "orders", "spend_usd"], [{ by: "orders", dir: "asc" }]), details(["draft_note"]), watch("Monday")] }),
  },
};

/** A recipe with the owner's inputs, built and checked: { tool } or { say }. */
export function recipe(id, inputs = {}) {
  const r = RECIPES[id];
  if (!r) return { say: `There is no recipe "${String(id).slice(0, 40)}". The recipes: ${Object.keys(RECIPES).join(", ")}.` };
  for (const [k, spec] of Object.entries(r.inputs)) {
    const v = inputs[k];
    if ((v == null || v === "") && spec.required) return { say: `${id} needs ${k}: ${spec.means}.` };
    if (v != null && spec.choices && !spec.choices.includes(v)) return { say: `${k} is one of ${spec.choices.join(", ")}.` };
    if (v != null && spec.type === "number" && !Number.isFinite(v)) return { say: `${k} is a number.` };
  }
  const unknown = Object.keys(inputs).filter((k) => !r.inputs[k]);
  if (unknown.length) return { say: `${id} takes ${Object.keys(r.inputs).join(", ") || "nothing"}; not ${unknown.join(", ")}.` };
  // an input left empty takes its default
  return checkTool(r.build(Object.fromEntries(Object.entries(inputs).filter(([, v]) => v != null && v !== ""))));
}
