/**
 * The first minute of building a tool (lib/shape.js, docs/build/SHAPE.md): what the form opens with for the kind chosen,
 * and a few examples to start from in one tap. Both are read off the business's own things: an example whose list would be
 * empty, or would be everything, is not offered. What a kind only this business keeps is known by is worked out from what
 * is on it, by the same rules for every business.
 *
 *   firstForm(kind, ont, map)          the boxes a new tool opens with: columns, order, one chart, filters
 *   examplesOf(kind, ont, map, specOf)  up to five { key, name, count, where, sort, show } to lay over it, as the boxes take
 *                                      them
 *
 * Pure: no clock, no storage, no network. Days are counted from the files' last day.
 */
import { columnsOf } from "./ontology_page.js";
import { checkTool, propSaid, runTool } from "./tool.js";

const MOST = 5;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** The kinds a chart of names suits, biggest first, and the day each of the others happened on. */
const BY_NAME = ["customer", "item", "supplier"];
const HAPPENED = { order: "date", order_line: "date", return: "date", payment: "paid", supplier_bill: "date", quote: "date", job: "due", purchase_order: "ordered" };

const c = (p, op, v = "", when = "") => ({ p, op, v: String(v), when });
/** What an owner of any business asks of a shared kind first: [name, conditions, the order, "desc" or "asc"]. */
const ASKED = {
  customer: [["Quiet for 60 days", [c("last_order", "<", 60, "ago")], "spend_usd"], ["Owe you money", [c("open_usd", ">", 0)], "open_usd"], ["Buying less than usual", [c("spend_change_pct", "<", -25)], "usual_4_weeks_usd"], ["New in the last 90 days", [c("first_order", ">=", 90, "ago")], "first_order"]],
  item: [["Not sold in 90 days", [c("last_sold", "<", 90, "ago")], "last_sold"], ["Margin under 20%", [c("margin_pct", "<", 20)], "margin_pct", "asc"]],
  order: [["Past due", [c("open", "yes"), c("days_past_due", ">", 0)], "days_past_due"], ["Not paid yet", [c("open", "yes")], "total_usd"], ["In the last 7 days", [c("date", ">=", 7, "ago")], "date"]],
  order_line: [["In the last 7 days", [c("date", ">=", 7, "ago")], "amount_usd"]],
  return: [["In the last 30 days", [c("date", ">=", 30, "ago")], "date"]],
  payment: [["Paid late", [c("days_after_due", ">", 0)], "days_after_due"], ["In the last 7 days", [c("paid", ">=", 7, "ago")], "paid"]],
  supplier: [["Something on order", [c("open_orders", ">", 0)], "open_orders"], ["No bill in 90 days", [c("last_bill", "<", 90, "ago")], "last_bill"]],
  supplier_bill: [["In the last 30 days", [c("date", ">=", 30, "ago")], "amount_usd"], ["Credits", [c("credit", "yes")], "date"]],
  purchase_order: [["Not arrived yet", [c("open", "yes")], "ordered", "asc"], ["Took over 14 days", [c("lead_days", ">", 14)], "lead_days"]],
  stock: [["Running low", [c("running_low", "yes")], "days_left", "asc"], ["Under two weeks left", [c("days_left", "<", 14)], "days_left", "asc"]],
  price: [["Paid today", [c("current", "yes")], "unit_price_usd"], ["Went up", [c("change_pct", ">", 0)], "change_pct"]],
  agreed_price: [["Ends in the next 30 days", [c("to", ">=", 0, "ago"), c("to", "<=", 30, "ahead")], "to", "asc"]],
  quote: [["Still open", [c("status", "=", "open")], "total_usd"]],
  job: [["Not done, past its day", [c("status", "=", "open"), c("due", "<", 0, "ago")], "due", "asc"], ["Still open", [c("status", "=", "open")], "due", "asc"]],
};

const filled = (xs, p) => xs.map((x) => x[p]).filter((v) => v != null && v !== "");
/** Words and yes or no a business uses a few of again and again, so they sort its things into parts. */
function fewOf(props, xs) {
  return Object.keys(props).slice(1).filter((p) => ["text", "yes/no"].includes(props[p].type)).filter((p) => { const vs = filled(xs, p), k = new Set(vs).size; return k > 1 && k <= 12 && k < vs.length; });
}
/** A round number most are under and some are over: a quarter of them pass it, or fewer. */
function highOf(xs, p) {
  const vs = filled(xs, p).filter((v) => typeof v === "number" && v > 0).sort((a, b) => a - b);
  if (vs.length < 4) return null;
  const q = vs[Math.floor(vs.length * 0.75)], step = 10 ** Math.floor(Math.log10(q)), at = Math.floor((q / step) * 2) / 2 * step;
  return at >= 1 && vs.some((v) => v > at) ? Math.floor(at) : null;
}
const isMoney = (props, p) => props[p]?.unit === "$";

export function firstForm(kind, ont, map) {
  const props = map.propertiesOf(kind), xs = ont.things(kind), show = columnsOf(kind, () => props).filter((p) => Object.hasOwn(props, p)), few = fewOf(props, xs);
  const money = show.find((p) => isMoney(props, p)), by = money ?? show.find((p) => props[p].type === "date") ?? show.find((p) => props[p].type === "number") ?? "";
  const measure = money ? { agg: "sum", mp: money } : { agg: "count", mp: "" }, months = (p) => new Set(filled(xs, p).map((d) => String(d).slice(0, 7))).size > 1;
  const day = Object.hasOwn(HAPPENED, kind) ? HAPPENED[kind] : map.kinds[kind].own ? Object.keys(props).find((p) => props[p].type === "date" && months(p)) : null;
  const chart = (more) => [{ id: "", kind: "bar", by: "", bucket: "", split: "", label: "", ...measure, ...more }];
  const charts = BY_NAME.includes(kind) && money && xs.length > 1 ? chart({ by: Object.keys(props)[0] })
    : map.kinds[kind].own && few.length ? chart({ kind: "pie", by: few[0], agg: "count", mp: "" })
    : day && Object.hasOwn(props, day) && months(day) ? chart({ by: day, bucket: "month" }) : [];
  return { name: "", asked: "", every: "0", of: kind, show: show.map((p) => ({ p, fill: false })), sort: { p: by, dir: "desc" }, where: [], any: [], calcs: [], charts, rest: [], filters: few.slice(0, 3) };
}

/** What a kind's own columns ask by themselves: its rarest word, its biggest, what is behind it and what is coming. */
function readOff(kind, ont, map) {
  const props = map.propertiesOf(kind), xs = ont.things(kind), out = [], end = ont.asOf, own = map.kinds[kind].own;
  if (own) for (const p of fewOf(props, xs).slice(0, 2)) {
    if (props[p].type === "yes/no") { out.push([cap(propSaid(p)), [c(p, "yes")], ""]); continue; }
    const n = new Map(); for (const v of filled(xs, p)) n.set(v, (n.get(v) ?? 0) + 1);
    const [word] = [...n].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))[0];
    out.push([`${cap(propSaid(p))}: ${word}`, [c(p, "=", word)], ""]);
  }
  const cols = own ? Object.keys(props) : columnsOf(kind, () => props), number = cols.find((p) => isMoney(props, p)) ?? cols.find((p) => props[p]?.type === "number"), high = number ? highOf(xs, number) : null;
  if (high) out.push([`${cap(propSaid(number))} over ${isMoney(props, number) ? "$" : ""}${high.toLocaleString("en-US")}`, [c(number, ">", high)], number]);
  if (own) for (const p of cols.filter((x) => props[x].type === "date").slice(0, 2)) {
    out.push([`${cap(propSaid(p))} in the next 30 days`, [c(p, ">=", 0, "ago"), c(p, "<=", 30, "ahead")], p, "asc"], [`${cap(propSaid(p))} over 90 days ago`, [c(p, "<", 90, "ago")], p, "asc"]);
  }
  return end ? out : [];
}

export function examplesOf(kind, ont, map, specOf) {
  const props = map.propertiesOf(kind), all = ont.things(kind).length, base = columnsOf(kind, () => props).filter((p) => Object.hasOwn(props, p)), out = [], seen = new Set();
  for (const [name, where, by, dir = "desc"] of [...(Object.hasOwn(ASKED, kind) ? ASKED[kind] : []), ...readOff(kind, ont, map)]) {
    if (out.length >= MOST) break;
    if (where.some((w) => !Object.hasOwn(props, w.p)) || (by && !Object.hasOwn(props, by))) continue;
    const { tool } = checkTool({ name, of: kind, where: where.map((w) => specOf(w, props)), blocks: [{ id: "rows", block: "table", show: [base[0]], limit: 1 }] }, map), count = tool ? runTool(tool, ont).count : 0;
    const key = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
    if (!count || count === all || seen.has(key)) continue;
    seen.add(key);
    // what it is picked by is on it, right after the name
    const show = [...new Set([base[0], ...where.map((w) => w.p), ...(by ? [by] : []), ...base.slice(1)])].filter((p) => props[p].type !== "yes/no" || base.includes(p)).slice(0, 6);
    out.push({ key, name, count, where, show: show.map((p) => ({ p, fill: false })), sort: by ? { p: by, dir } : null });
  }
  return out;
}
