/**
 * Whether a figure is what its name says (docs/build/TOGETHER.md). The files hold what is overdue, what is owed, what is on
 * hand: a figure called by one of those and worked out from something else puts a wrong number on Today under a true name.
 *
 *   calledWrong(own, tool, map, strip)   the first name on a list that isn't true of it, or null:
 *        { is: "figure"|"label"|"name", words, said, from, formula, measure, of }   said: what it claims to be; from: what that is worked out from
 *        strip(words) takes the owner's own names out first, so a customer called On Hand Supply is not read as stock
 *        Of one from our own recipe book only the name is asked about: its figures are ours, and are what they are called.
 *   calledNote(own, tool, map)           that as a remark under a list the owner keeps, or "". A list from their own AI is refused
 *                                        with one of these (lib/mcp/lists.js) or not drawn (lib/ai_draft.js)
 *
 * What a figure is worked out from is followed to the end: through every calculation it stands on, and the conditions that
 * chose what was added up. Dollars are held to more than a count is: every dollar in what is owed must be a dollar owed. Pure.
 */
import { lookedAt } from "./ai_words.js";
import { typedIn } from "./typed_in.js";

const DUE = ["due", "days_past_due", "days_after_due"], LATE = [...DUE, "paid", "days_past_usual", "usual_gap_days", "gap_this_long_pct", "days_since_order", "days_since_sold", "lead_days", "ordered", "received", "to_come", "done", "status"];
const OPEN = ["left_usd", "open_usd"], OWED = [...OPEN, "open", "paid", "days_past_due"], STOCK = ["on_hand", "days_left", "running_low", "order_qty"];
const SOLD = ["spend_usd", "sales_usd", "total_usd", "amount_usd", "avg_order_usd", "last_order_usd", "last_4_weeks_usd", "usual_4_weeks_usd", "unit_price_usd", "price_usd", "unit_cost_usd"];
const has = (x, props) => props.includes(x.prop) || x.where.some((p) => props.includes(p));
/** A dollar still to be paid: one the files call open, or an invoice's own dollars where only the open ones were added up. */
const owed = (x) => OPEN.includes(x.prop) || (["order", "order_line"].includes(x.kind) && x.where.some((p) => OWED.includes(p)));
const dollars = (xs) => xs.filter((x) => x.usd);

/** said: the claim, as a sentence has it. from: what to work it out from. any: of anything it reads; usd: of its dollars, where it is in dollars. */
const HELD = [
  { word: /\b(over ?due|past ?due|arrears)\b/, said: "overdue", from: "days_past_due and left_usd on their orders", any: (x) => has(x, LATE), usd: (xs) => xs.every(owed) && xs.some((x) => has(x, DUE)) },
  { word: /\b(owed?|owes|owing|unpaid|not paid|amount due|receivables?|debts?|to collect)\b/, said: "owed", from: "left_usd on their orders, or open_usd on their customers", any: (x) => has(x, [...OWED, "due", "days_to_pay"]), usd: (xs) => xs.every(owed) },
  { word: /\bbalances?\b/, said: "a balance", from: "left_usd on their orders, or open_usd on their customers", usd: (xs) => xs.every(owed) },
  { word: /\boutstanding\b/, said: "outstanding", from: "what is still open", any: (x) => has(x, [...OWED, "due", "days_to_pay", "status", "to_come", "received", "done"]) },
  { word: /\b(on ?hand|in ?stock|stock (left|levels?)|inventory)\b/, said: "on hand", from: "on_hand in their stock count", any: (x) => has(x, STOCK) },
  { word: /\bon ?order\b/, said: "on order", from: "to_come on their purchase orders", any: (x) => has(x, ["on_order", "to_come", "order_qty"]) || x.kind === "purchase_order" },
  { word: /\b(margins?|profits?)\b/, said: "a margin", from: "what they paid as well as what they charge", any: (x) => has(x, ["margin_pct"]) || /cost/.test(x.prop ?? "") || x.kind === "supplier_bill" },
  { word: /\bpaid\b/, said: "paid", from: "their payments", any: (x) => has(x, ["paid", "days_to_pay", "unit_price_usd"]) || ["payment", "supplier_bill"].includes(x.kind) },
  { word: /\b(sales|sold|spend|spent|revenue|billed|invoiced)\b/, said: "what was sold or spent", from: "their invoices or their supplier bills", usd: (xs) => xs.some((x) => SOLD.includes(x.prop)) },
];
const AGG = ["sum", "avg", "median", "max", "min", "first"];

export function calledWrong(own, tool, map, strip = (s) => s) {
  const calcs = (tool?.blocks ?? []).filter((b) => b.block === "calculation"), typed = tool ? typedIn(tool, map) : new Map();
  const calcOf = (kind, name) => calcs.find((c) => c.of === kind && c.name === name), endOf = (kind, path) => path.reduce((k, l) => map.linksOf(k).find((x) => x.link === l)?.to ?? k, kind);
  const leaf = (kind, prop, where) => ({ kind, prop, where, usd: map.propertiesOf(kind)[prop]?.unit === "$" });
  /** Everything a property is worked out from, each with the conditions that chose it. */
  const readOf = (kind, prop, where, seen) => {
    const c = calcOf(kind, prop);
    if (!c) return [leaf(kind, prop, where)];
    if (seen.has(c)) return [];
    return c.rank ? readOf(kind, c.rank.by, where, new Set([...seen, c])) : reads(c.formula, kind, where, new Set([...seen, c]));
  };
  const chose = (list, kind, seen = new Set()) => (list ?? []).flatMap((w) => readOf(kind, w.property, [], seen).flatMap((x) => [x.prop, ...x.where])).filter(Boolean);
  const reads = (o, kind, where, seen = new Set()) => {
    if (!o || typeof o !== "object" || "number" in o) return [];
    if ("property" in o) return readOf(kind, o.property, where, seen);
    if (o.days_since) return reads(o.days_since, kind, where, seen);
    if (o.count) { const end = endOf(kind, o.count.path); return [{ kind: end, prop: null, where: chose(o.count.where, end, seen), usd: false }]; }
    const k = AGG.find((a) => o[a]);
    if (k) { const end = endOf(kind, o[k].path); return readOf(end, o[k].property, [...where, ...chose(o[k].where, end, seen)], seen); }
    return [...reads(o.a, kind, where, seen), ...reads(o.b, kind, where, seen)];
  };
  const wrong = (words, xs, usd) => {
    const s = strip(words), is = [lookedAt(s), s.toLowerCase()].map((x) => x.replace(/[_\s-]+/g, " "));
    return HELD.find((h) => {
      if (!is.some((x) => h.word.test(x))) return false;
      // one of their own kinds of thing can hold it under its own name
      if (xs.some((x) => x.prop && h.word.test(x.prop.replace(/_/g, " ")))) return false;
      if (usd && h.usd) { const all = dollars(xs); return !(all.length && h.usd(all)); }
      return h.any ? !xs.some(h.any) : false;
    });
  };
  if (tool) {
    const base = chose([...(tool.where ?? []), ...(tool.any ?? [])], tool.of), all = base.map((p) => leaf(tool.of, p, []));
    const inUsd = (unit, xs) => unit === "$" || (unit == null && xs.some((x) => x.usd));
    for (const c of calcs) {
      const xs = readOf(c.of, c.name, c.of === tool.of ? base : [], new Set()), words = c.name.replace(/_usd$/, "").replace(/_/g, " ");
      const h = wrong(words, typed.get(c.name)?.how === "all" ? [] : xs, inUsd(c.unit, xs) || /_usd$/.test(c.name));
      if (h && !own?.recipe) return { is: "figure", words: words.charAt(0).toUpperCase() + words.slice(1), said: h.said, from: h.from, formula: c.formula ?? null, of: c.of };
      all.push(...xs);
    }
    for (const b of tool.blocks) for (const f of b.figures ?? []) {
      const where = [...base, ...chose(f.where, tool.of)], p = f.measure.property, xs = p ? readOf(tool.of, p, where, new Set()) : [{ kind: tool.of, prop: null, where, usd: false }];
      const h = wrong(f.label, typed.get(p)?.how === "all" ? [] : xs, p != null && inUsd(map.propertiesOf(tool.of)[p]?.unit ?? calcOf(tool.of, p)?.unit, xs));
      if (h && !own?.recipe) return { is: "label", words: f.label, said: h.said, from: h.from, measure: f.measure, of: tool.of };
      all.push(...xs);
    }
    // how long ago something was is on many a list; it makes one overdue only where the list was chosen by it
    for (const b of tool.blocks) if (b.block !== "details") for (const p of [...(Array.isArray(b.show) ? b.show : []), b.by, b.date, b.x, b.measure?.property, ...(b.measures ?? []).map((m) => m.property)]) if (typeof p === "string" && !/^days_since/.test(p)) all.push(...readOf(tool.of, p, base, new Set()));
    return named(all);
  }
  // a question of one table, a figure or a reading: its name is held to whatever it reads
  const strings = (x) => (typeof x === "string" ? [x.split(":")[0]] : x && typeof x === "object" ? Object.values(x).flatMap(strings) : []);
  return named([...strings(own?.query), own?.measure, ...(READS[own?.reading] ?? [])].filter(Boolean).map((p) => ({ kind: own.query?.table === "purchase_orders" ? "purchase_order" : own.query?.table === "payments" ? "payment" : own.query?.table === "bills" ? "supplier_bill" : null, prop: p, where: [], usd: false })));
  function named(xs) {
    const words = String(own?.name ?? tool?.name ?? ""), h = wrong(words, xs, false);
    return h ? { is: "name", words, said: h.said, from: h.from } : null;
  }
}
const READS = { slow_payers: ["days_to_pay", "open_usd"], running_low: ["on_hand"], supplier_rises: ["unit_cost_usd"], slipping: ["days_past_usual"], dropped: ["days_past_usual"], lapsed: ["days_past_usual"], stale_prices: ["unit_price_usd"] };

export function calledNote(own, tool, map) {
  // a list with columns left out for the person reading it can lose what made its name true
  const w = calledWrong(own?.part ? { ...own, name: "" } : own, tool, map);
  return w ? `${w.is === "name" ? "This list" : `“${w.words}”`} is called ${w.said}, but it is not worked out from what is ${w.said.replace(/^an? /, "")} in your files.` : "";
}
