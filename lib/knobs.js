/**
 * What an owner can move on a list (docs/build/BUILD.md, "Working on it"): the controls it really has, read out of the list itself, and one
 * moved. A recipe's own inputs, the line a measure, a query or a reading is drawn at, the numbers a composed tool is held to,
 * what comes first, which day it shows, who gets it, and up to three conditions more (lib/own.js `order` and `only`). Nothing
 * here is drawn that does not change the list.
 *
 *   knobsOf(own, { inputs, picks, who })  -> [knob], in the order they are shown:
 *       { id, kind: "slide", label, value, unit, min, max, step, on: { by, op } | null }   on: the column it is a line on, so
 *                                             the rows can move while the thumb does; null where the list is worked out again
 *       { id, kind: "pick", label, value, options: [{ v, name }] }
 *       { id, kind: "off", label, value }     one of the owner's own conditions, a press takes it off
 *       picks: who a row can be given to ([{ id, name, role, can }], lib/work.js); who: the one new rows go to now
 *   turned(own, tries, { inputs, map, picks })  the list with what was moved: { own, who } or { say }
 *       tries: { [knob id]: value }, as a page or a sentence (lib/change_said.js) sends it; nothing else is read from it
 *   triesIn(text), triesOut(tries)        the same in an address, held to what a knob can be
 *   columnsOf(own, inputs)                the columns its rows show, each { by, label, unit, type }
 *
 * Pure: no clock, no storage, no network.
 */
import { mapShape } from "./ontology.js";
import { withAi } from "./worked_out.js";
import { MAX_ONLY, MEASURES, WEEKDAYS, asShown, readOwn, toolOf } from "./own.js";

import { condSaid, listOf, propSaid } from "./tool.js";
import { RECIPES } from "./tool_recipes.js";

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** A column in the words an owner reads it by. One not here is said by its own name. */
const LABEL = {
  last_order: "Last order", days_past_usual: "Past their usual", spend_a_year_usd: "Spent in a year", days_since_item: "Since they bought it", times_bought: "Orders of it", total_usd: "Amount", left_usd: "Left to pay", days_past_due: "Late",
  late_usd: "Owes past due", late_invoices: "Invoices", oldest_late_days: "Oldest", unit_price_usd: "Pays", usual_usd: "Others pay", behind_pct: "Under by", worth_usd: "Comes to in a year", cost_then: "You paid", cost_now: "You pay now",
  rise_pct: "Up", more_a_year_usd: "More a year", paid_more_usd: "Extra paid so far", went_up_days_ago: "Days since it went up", rank: "Place", price_up_each: "You raised it by", to: "Last bought", po: "Order number", kind: "Kind of business", last_price_usd: "You sell it at", short_a_year_usd: "Short in a year", ordered: "Ordered", qty: "How many", usual_days: "They usually take", days_over: "Over by", amount_usd: "Amount",
  times_entered: "Times in your books", off_pct: "Off by", from: "Since", on_hand: "On the shelf", a_week: "Goes in a week", days_left: "Left", order_qty: "Order", spend_usd: "Spent with you", period_usd: "Spent", before_usd: "Before that", change_pct: "Change",
  margin_now: "Margin now", margin_then: "Margin then", price_now: "You sell it at", made_now: "Materials", margin_change: "Down by", days_to_pay: "Takes to pay", terms_days: "Terms", open_usd: "Owes now", recent_usd: "Lately", down_usd: "Down by", first_order: "First order",
  orders: "Orders", open_orders: "Orders still to arrive", bills: "Bill lines", times: "Invoices at that price", date: "Day", account: "Customer",
};
const OWN_LABEL = { ordering_less: { usual_usd: "Usual" }, price_slips: { usual_usd: "Usually pays", unit_price_usd: "Charged" }, never_bought: { last_order: "Last order" } };
export const labelOf = (p, id = null) => OWN_LABEL[id]?.[p] ?? LABEL[p] ?? cap(propSaid(p).trim());
/** What comes first, said by the column it is by. */
const FIRST = { rise_pct: "Biggest rise", more_a_year_usd: "Costs you most", paid_more_usd: "Cost you most", spend_a_year_usd: "Spends most", days_past_usual: "Longest quiet", days_since_item: "Longest quiet", total_usd: "Biggest", left_usd: "Biggest", past_due_usd: "Biggest", days_past_due: "Latest", late_usd: "Owes most", oldest_late_days: "Latest", worth_usd: "Worth most", behind_pct: "Furthest under",
  short_a_year_usd: "Costs you most", days_over: "Latest", ordered: "Ordered first", amount_usd: "Biggest", days_left: "Runs out first", spend_usd: "Spends most", period_usd: "Biggest", change_pct: "Fell most", margin_change: "Fell most", days_to_pay: "Slowest", open_usd: "Owes most", down_usd: "Lost most", from: "Newest", date: "Newest", orders: "Ordered least" };
/** The columns where the least comes first. */
const LOW = new Set(["days_left", "margin_change", "change_pct", "orders", "behind_pct", "ordered", "due", "last_order"]);
const NAMES = new Set(["account", "supplier", "item", "kind", "order", "po", "bill", "quote", "job", "status"]);
const dirOf = (p) => (NAMES.has(p) || LOW.has(p) ? "asc" : "desc");

const S = (label, more = {}) => ({ kind: "slide", label, ...more });
/**
 * Each recipe's inputs as controls. on: the column the line is on, with its op, where moving it only takes rows off and puts them back.
 * over: a total the rows can be held to beside it (kept in `only`).
 */
const RECIPE = {
  gone_quiet: { days: S("Past their usual by more than", { max: 90, unit: "days", on: ["days_past_usual", ">"] }), over: ["spend_a_year_usd", "Spends more a year than"] },
  item_lapsed: { days: S("None of it in more than", { max: 180, unit: "days", on: ["days_since_item", ">"] }) },
  late_invoices: { late_by: S("Late by more than", { min: 0, max: 90, unit: "days", on: ["days_past_due", ">"] }), by: { kind: "pick", label: "A row for", options: [["invoice", "Each invoice"], ["customer", "Each customer"]] }, over: ["past_due_usd", "For more than"] },
  prices_behind: { mistakes_only: { kind: "pick", label: "Prices you agreed", options: [[true, "Leave out"], [false, "Show"]] }, over: ["worth_usd", "Comes to more a year than"] },
  supplier_rises: { pct: S("Up more than", { min: 1, max: 25, step: 0.5, unit: "%", on: ["rise_pct", ">"] }), over: ["paid_more_usd", "Cost me more than"] },
  cost_up_price_not: { over: ["short_a_year_usd", "Costs me more a year than"] },
  never_arrived: { days: S("Over their usual by more than", { min: 0, max: 60, unit: "days", on: ["days_over", ">"] }) },
  billed_twice: { over: ["amount_usd", "For more than"] },
  price_slips: {},
  running_low: { materials: { kind: "pick", label: "Show", options: [[false, "Everything"], [true, "Only materials"]] } },
  never_bought: { over: ["spend_usd", "Spent with me more than"] },
  biggest: { top: S("How many", { max: 50, unit: null, on: ["rank", "<="] }), days: { kind: "pick", label: "Over the last", options: [[30, "Month"], [90, "3 months"], [180, "6 months"], [365, "Year"]], many: "days" } },
  quotes: { over: ["total_usd", "For more than"] },
  margin_fell: { days: { kind: "pick", label: "Against", options: [[90, "3 months ago"], [180, "6 months ago"], [365, "A year ago"]], many: "days" } },
  slow_payers: { days: S("Takes longer than", { max: 120, unit: "days", on: ["days_to_pay", ">"] }), over: ["open_usd", "Owes more than"] },
  ordering_less: { pct: S("Down more than", { min: 5, max: 100, step: 5, unit: "%", on: ["change_pct", "<"], flip: true }), top: S("Of my biggest", { max: 100, unit: null, on: ["rank", "<="] }), weeks: { kind: "pick", label: "Over the last", options: [[4, "4 weeks"], [8, "8 weeks"], [12, "12 weeks"]], many: "weeks" } },
  month_by_month: { by: { kind: "pick", label: "A row for", options: [["customer", "Each customer"], ["item", "Each item"]] } },
  opened: { days: { kind: "pick", label: "Opened in the last", options: [[90, "3 months"], [180, "6 months"], [365, "Year"]], many: "days" } },
};

/** The stops a dollar line can be drawn at, and the one past the most of them all. */
const STOPS = [0, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
const LINES = new Set([">", ">=", "<", "<="]);
const whole = (own) => String(own.every ?? "day");
/** The furthest a slider goes: past what it is set at, and to a round number. */
const far = (v, least) => { const x = Math.max(Math.abs(v) * 3, least), p = 10 ** Math.floor(Math.log10(x)); return Math.ceil(x / p) * p; };
const unitOf = (p, given = null) => given ?? (/_usd$/.test(p) ? "$" : /_pct$/.test(p) ? "%" : /^days_|_days$/.test(p) ? "days" : null);

/** The table its rows are in, or null for a grid, a measure, a reading or a query. */
export const tableOf = (own, inputs) => { const t = toolOf(own, inputs), l = t && listOf(t); return l?.block?.block === "table" ? { tool: l.tool, table: l.block } : null; };
const columnOf = (tool, map, p) => {
  const c = tool.blocks.find((b) => b.block === "calculation" && b.of === tool.of && b.name === p), d = map.propertiesOf(tool.of)[p];
  return { unit: c?.unit ?? d?.unit ?? null, type: c ? "number" : d?.type ?? "text" };
};
export function columnsOf(own, inputs) {
  const t = tableOf(own, inputs), map = mapShape(inputs?.setup);
  return t ? t.table.show.map((p) => ({ by: p, label: labelOf(p, own.recipe), ...columnOf(t.tool, map, p) })) : [];
}
/** The one condition an owner's "worth over" slider keeps, among those laid on the list. */
const overIn = (own, p) => own.only?.find((w) => w.property === p && w.op === ">" && typeof w.value === "number") ?? null;
/** The dollars a list's rows can be held to: a recipe's own, else the first total a composed tool shows. */
function overOf(own, inputs) {
  const at = own.recipe ? RECIPE[own.recipe]?.over : null, t = tableOf(own, inputs);
  if (!t) return null;
  if (at) return t.table.show.includes(at[0]) ? { by: at[0], label: at[1] } : own.recipe === "late_invoices" && t.table.show.includes("late_usd") ? { by: "late_usd", label: "Owes more than" } : null;
  if (own.recipe) return null;
  const map = mapShape(inputs?.setup), p = t.table.show.find((x) => columnOf(t.tool, map, x).unit === "$" && !t.tool.where.some((w) => w.property === x));
  return p ? { by: p, label: `${labelOf(p)} over` } : null;
}

function orderKnob(own, inputs) {
  const t = tableOf(own, inputs);
  if (!t) return null;
  const map = mapShape(inputs?.setup), now = t.table.sort[0] ?? null, seen = new Set(), options = [];
  const add = (p, dir = dirOf(p)) => { if (p && t.table.show.includes(p) && !seen.has(p)) { seen.add(p); options.push({ v: `${p}:${dir}`, name: `${p}:${dir}` === "days_since_item:asc" ? "Stopped last" : NAMES.has(p) ? labelOf(p) : dir === dirOf(p) ? FIRST[p] ?? labelOf(p) : `${labelOf(p)}, ${dir === "asc" ? "least" : "most"} first` }); } };
  const base = tableOf({ ...own, order: undefined }, inputs)?.table.sort[0];
  add(now?.by === base?.by ? now?.by : base?.by, now?.by === base?.by ? now?.dir : base?.dir);
  add(now?.by, now?.dir);
  for (const p of t.table.show) if (options.length < 3 && ["number", "date"].includes(columnOf(t.tool, map, p).type) && FIRST[p]) add(p);
  for (const p of ["supplier", "account", "item"]) if (options.length < 4) add(p);
  const names = new Set(options.map((o) => o.name));
  return options.length > 1 ? { id: "order", kind: "pick", label: "In order of", value: now ? `${now.by}:${now.dir}` : options[0].v, options: names.size === options.length ? options : options.map((o, i) => (options.findIndex((x) => x.name === o.name) === i ? o : { ...o, name: labelOf(o.v.split(":")[0], own.recipe) })) } : null;
}

const DAYS = () => [{ v: "day", name: "Every morning" }, ...[1, 2, 3, 4, 5, 6, 7].map((d) => ({ v: String(d), name: `Every ${WEEKDAYS[d]}` })), { v: "0", name: "Only when I open it" }];

/** A line on days as somebody would say it: over it, then under it. */
const LINE_SAID = { days_since_sold: ["Not sold in more than", "Sold in the last"], days_since_order: ["No order in more than", "Ordered in the last"], days_past_due: ["Late by more than", "Late by less than"], days_since_paid: ["Not paid in more than", "Paid in the last"] };
/** A fall is said as somebody says one, "down more than 25%", and kept as the minus it is. */
const falls = (p, v) => v < 0 && /(?:^|_)(?:change|value)(?:_|$)/.test(p);
const DOWN = (op) => `Down ${op === "over" || op[0] === ">" ? "less" : "more"} than`;
/** The line controls of a list that is no recipe: a measure's, a reading's or a query's line, and each number a composed tool or a query is held to. */
function linesOf(own, inputs) {
  if (own.measure) {
    const m = MEASURES[own.measure], v = own.value;
    if (falls("value", v) && m.unit === "%") return [S(DOWN(own.op), { id: "value", value: -v, unit: "%", min: 0, max: 100, step: 1, flip: true, on: ["value", own.op === "over" ? ">" : "<"] })];
    return [S(own.op === "over" ? "More than" : "Less than", { id: "value", value: v, unit: m.unit, min: v < 0 ? -100 : 0, max: v < 0 ? 0 : far(v, m.unit === "$" ? 1000 : 30), step: 1, on: ["value", own.op === "over" ? ">" : "<"] })];
  }
  const line = own.line ? [S(`${labelOf(own.line.field)} ${own.line.op}`, { id: "line", value: own.line.value, unit: unitOf(own.line.field), min: 0, max: far(own.line.value, 10), on: ["value", own.line.op === "over" ? ">" : "<"] })] : [];
  if (own.reading) return line;
  const from = own.tool ? own.tool.where.map((w) => [w.property, w]) : (own.query?.where ?? []).map((w) => [w.field, w]), map = mapShape(inputs?.setup);
  const unit = (p) => (own.tool ? columnOf(own.tool, map, p).unit : unitOf(p));
  const lines = from.map(([p, w], i) => (LINES.has(w.op) && typeof w.value === "number" ? falls(p, w.value) && unit(p) === "%" ? S(DOWN(w.op), { id: `w${i}`, value: -w.value, unit: "%", min: 0, max: 100, flip: true, on: own.tool ? [p, w.op] : null }) : S(LINE_SAID[p]?.[w.op[0] === ">" ? 0 : 1] ?? `${labelOf(p)} ${w.op[0] === ">" ? "over" : "under"}`, { id: `w${i}`, value: w.value, unit: unit(p), min: w.value < 0 ? -far(w.value, 10) : 0, max: w.value < 0 ? 0 : far(w.value, 10), step: Number.isInteger(w.value) ? 1 : 0.5, on: own.tool ? [p, w.op] : null }) : null)).filter(Boolean);
  return [...line, ...lines].slice(0, 2);
}

export function knobsOf(kept, { inputs = null, picks = [], who = null } = {}) {
  const own = asShown(kept), out = [], rec = own.recipe ? RECIPE[own.recipe] ?? {} : null;
  const slide = (k) => ({ min: 1, step: 1, unit: null, ...k, max: Math.max(k.max ?? 100, k.value), on: k.on ? { by: k.on[0], op: k.on[1] } : null });
  if (rec) {
    const t = tableOf(own, inputs);
    for (const [name, k] of Object.entries(rec)) {
      if (name === "over") continue;
      const spec = RECIPES[own.recipe].inputs[name], v = own.inputs?.[name] ?? spec.default;
      if (k.kind === "slide") { const sees = k.on && t && t.tool.where.some((w) => w.property === k.on[0]); out.push(slide({ ...k, id: name, value: k.flip ? -v : v, on: sees ? k.on : null })); } else {
        const options = k.options.map(([x, n]) => ({ v: String(x), name: n }));
        if (!options.some((o) => o.v === String(v))) options.push({ v: String(v), name: `${v} ${k.many ?? ""}`.trim() });
        out.push({ id: name, kind: "pick", label: k.label, value: String(v), options });
      }
    }
  } else out.push(...linesOf(own, inputs).map(slide));
  const over = overOf(own, inputs);
  // one line is enough to start from: the dollars come up beside it only where the list has no other, or once they are set
  if (over && (overIn(own, over.by) || !out.some((k) => k.kind === "slide"))) { const v = overIn(own, over.by)?.value ?? 0; out.push({ id: "over", kind: "slide", label: over.label, value: v, unit: "$", stops: STOPS.includes(v) ? STOPS : [...STOPS, v].sort((a, b) => a - b), min: 0, max: STOPS.at(-1), step: 1, on: { by: over.by, op: ">" } }); }
  const order = orderKnob(own, inputs);
  if (order) out.push(order);
  out.push({ id: "every", kind: "pick", label: "On Today", value: whole(own), options: DAYS() });
  const can = picks.filter((p) => p.can);
  if (can.length > 1) out.push({ id: "who", kind: "pick", label: "Who gets it", value: who ?? can[0].id, options: can.map((p, i) => ({ v: p.id, name: i === 0 ? "You" : p.name })) });
  (own.only ?? []).forEach((w, i) => { if (!(over && w === overIn(own, over.by))) out.push({ id: `only${i}`, kind: "off", label: `Only ${condSaid(w)}`, value: true }); });
  return out;
}

/** What may be tried, as an address carries it: short names, plain values, and the conditions a sentence laid on it. */
const MOST = 1500;
export function triesIn(text) {
  let raw = null;
  try { raw = JSON.parse(String(text ?? "").slice(0, MOST)); } catch { return {}; }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw).slice(0, 12)) {
    if (!/^[a-z][a-z_]{0,20}\d?$/.test(k)) continue;
    if (k === "only") out.only = (Array.isArray(v) ? v : []).slice(0, MAX_ONLY).filter((w) => w && typeof w.property === "string" && typeof w.op === "string" && ["string", "number", "boolean"].includes(typeof w.value)).map(({ property, op, value }) => ({ property, op, value }));
    else if (["string", "number", "boolean"].includes(typeof v)) out[k] = typeof v === "string" ? v.slice(0, 80) : v;
  }
  return out;
}
export const triesOut = (t) => (Object.keys(t ?? {}).length ? JSON.stringify(t) : "");

export function turned(own, tries = {}, { inputs = null, map = mapShape(inputs?.setup), picks = [], who = null } = {}) {
  let next = { ...asShown(own) }, to = who;
  // the conditions first, as they were when the page was drawn: a chip taken off names one of them by its place
  if (tries.only) next.only = tries.only;
  const off = Object.keys(tries).filter((k) => /^only\d$/.test(k) && [false, "false"].includes(tries[k])).map((k) => Number(k.slice(4)));
  if (off.length) next.only = (next.only ?? []).filter((_, i) => !off.includes(i));
  const wrong = { say: "That can't be moved on this one." };
  for (const [id, v] of Object.entries(tries)) {
    if (id === "only" || /^only\d$/.test(id)) continue;
    const n = Number(v), num = v !== "" && typeof v !== "boolean" && Number.isFinite(n);
    if (id === "every") { next.every = String(v) === "day" ? "day" : n; continue; }
    if (id === "who") { const p = picks.find((x) => x.id === v); if (!p) return { say: "They're not on your people." }; if (!p.can) return { say: `${p.name}'s role doesn't open this list. Change what they see in Settings, under Your people.` }; to = p.id; continue; }
    if (id === "order") { const [by, dir] = String(v).split(":"); next.order = { by, dir }; continue; }
    if (id === "over") {
      const o = overOf(next, inputs);
      if (!o || !num || n < 0) return wrong;
      const rest = (next.only ?? []).filter((w) => w !== overIn(next, o.by));
      next.only = n === 0 ? rest : [...rest, { property: o.by, op: ">", value: n }];
      continue;
    }
    if (own.recipe) {
      const k = RECIPE[own.recipe]?.[id], spec = RECIPES[own.recipe].inputs[id];
      if (!spec || (!k && id !== "item" && id !== "kind")) return wrong;
      next.inputs = { ...next.inputs, [id]: spec.type === "number" ? (num ? (k?.flip ? -n : n) : null) : spec.type === "yes/no" ? String(v) === "true" : String(v) };
      // a column the last order was by can be one the new shape has not got
      if (next.order && !tableOf({ ...next, order: undefined, only: undefined }, inputs)?.table.show.includes(next.order.by)) delete next.order;
      continue;
    }
    if (!num) return wrong;
    if (id === "value" && own.measure) next.value = falls("value", own.value) && MEASURES[own.measure].unit === "%" ? 0 - n : n;
    else if (id === "line" && own.line) next.line = { ...own.line, value: n };
    else if (/^w\d$/.test(id)) {
      const i = Number(id.slice(1)), was = own.tool ? own.tool.where[i] : own.query?.where?.[i], p = was?.property ?? was?.field;
      const fell = was && falls(p, was.value) && (own.tool ? columnOf(own.tool, map, p).unit : unitOf(p)) === "%", set = (ws) => ws.map((w, j) => (j === i ? { ...w, value: fell ? 0 - n : n } : w));
      if (own.tool && own.tool.where[i] && LINES.has(own.tool.where[i].op)) next.tool = { ...(next.tool ?? own.tool), where: set(next.tool.where) };
      else if (own.query?.where?.[i]) next.query = { ...next.query, where: set(next.query.where) };
      else return wrong;
    } else return wrong;
  }
  if (!next.only?.length) delete next.only;
  if (next.order && !Object.hasOwn(tries, "order") && !own.order) delete next.order;
  // an order that is the list's own is no change of the owner's
  if (next.order) { const base = tableOf({ ...next, order: undefined, only: undefined }, inputs)?.table.sort[0]; if (base && base.by === next.order.by && base.dir === next.order.dir) delete next.order; }
  if (!Object.keys(tries).length) return { own, who: to };
  const { made_at, proposed, group, versions, changed_at, item_named, ...raw } = next;
  const r = readOwn(raw, { rows: inputs?.rows ?? [], map });
  return r.say ? { say: r.say } : { own: withAi(r.own, [own]), who: to };
}
