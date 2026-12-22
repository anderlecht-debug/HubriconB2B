/**
 * What one piece of built software stands on: which of the owner's files, which things on their map, and where it shows
 * (docs/build/BUILD.md). It is read out of the build itself, never written by hand, so the drawing cannot say a build is
 * tied into something it does not use.
 *
 * Hagen, 2026-12-22: "it needs to be seamlessly integrated with their business as we want to be the foundation."
 *
 *   standsOn(own, inputs, map)      the kinds of thing a kept or ready list reads, the one it is about first
 *   wiringOf(own, { inputs, ont, asOf, shows, state })
 *        -> { files, kinds, built, shows, wires, more }     what lib/build_page.js draws. files and kinds each say whether they are in (have);
 *           shows is what the caller knows (Today's day, who has rows, pages, the report); more: live kinds it does not use
 *   wholeWiring(kept, { inputs, ont, most })   every kept piece on one drawing: kept is [{ own, today }]
 *   planWiring(plan, { inputs, ont })   the same for a bigger ask nothing is built from yet (lib/takes.js)
 *   traceOf(own, row, { inputs, ont })  one row followed back: { lines: [{ file, line, kind, day, who, what, value, was }], says }
 *
 * Pure: no clock, no storage, no network.
 */
import { dayValue } from "./model.js";
import { MEASURES, toolOf } from "./own.js";
import { SHARED, THINGS } from "./ontology.js";

/** Each source a kind can come from, in the words on the drawing, and how many lines of it are in. */
export const FILES = {
  invoices: { name: "Invoices", icon: "order", rows: (i) => i.rows, file: "invoices" },
  "paid dates": { name: "Invoices", icon: "order", rows: (i) => i.rows, file: "invoices", as: "invoices" },
  bills: { name: "Supplier bills", icon: "supplier_bill", rows: (i) => i.bills, file: "bills" },
  "purchase orders": { name: "Purchase orders", icon: "purchase_order", rows: (i) => i.pos, file: "pos" },
  "stock count": { name: "Stock count", icon: "stock", rows: (i) => i.sheet, file: "sheet" },
  entered: { name: "What you enter", icon: "edit" },
};
/** A reading is code, not a spec, so what each one reads is named here; lib/build_map.test.mjs fails when one is missing. */
export const READS = {
  slipping: ["customer", "order"], dropped: ["customer", "item", "order_line"], lapsed: ["customer", "order"],
  stale_prices: ["customer", "price", "item", "supplier_bill"], slow_payers: ["customer", "payment", "order"],
  supplier_rises: ["supplier", "supplier_bill", "item"], running_low: ["item", "stock", "order_line"],
};
/** What each bigger ask would stand on (lib/takes.js PLANS), the thing it is about first. */
export const PLAN_ON = {
  schedule: ["job", "item", "order"], job_cost: ["job", "material", "supplier_bill"], quote: ["quote", "customer", "item", "price"], machine: ["job"],
  deliveries: ["order", "customer"], retype: ["order", "supplier_bill"], know_how: ["customer", "item"], send: ["customer", "order", "payment"],
};
const TABLE_KIND = Object.fromEntries(Object.entries(THINGS).filter(([, d]) => d.table).map(([k, d]) => [d.table, k]));

export function standsOn(own, inputs, map = SHARED) {
  const spec = toolOf(own, inputs), on = new Set();
  if (spec) {
    on.add(spec.of);
    const walk = (x, of) => {
      if (Array.isArray(x)) return x.forEach((y) => walk(y, of));
      if (!x || typeof x !== "object") return undefined;
      if (Array.isArray(x.path)) { let k = of; for (const l of x.path) { k = map.linksOf(k).find((y) => y.link === l)?.to; if (!k) break; on.add(k); } }
      return Object.values(x).forEach((y) => walk(y, of));
    };
    for (const b of spec.blocks) walk(b, b.of ?? spec.of);
    // a supplier the list shows or filters by is on the map too
    if (on.has("item") && JSON.stringify(spec).includes('"supplier"')) on.add("supplier");
  } else if (own.reading) (READS[own.reading] ?? []).forEach((k) => on.add(k));
  else if (own.measure) (MEASURES[own.measure]?.of === "item" ? ["item", "order_line"] : ["customer", "order"]).forEach((k) => on.add(k));
  else if (own.query) on.add(TABLE_KIND[own.query.table] ?? "order_line");
  return [...on].filter((k) => map.kinds[k]);
}

const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const nameOf = (inputs, key) => { const f = inputs.files?.[key]; return typeof f === "string" ? f : Array.isArray(f) ? (f.length === 1 ? f[0] : `${f.length} files`) : null; };

function drawn(on, { inputs, ont }, whose) {
  const kinds = on.map((k) => ({ kind: k, name: ont.kinds[k].plural, n: ont.things(k).length, from: FILES[ont.kinds[k].from] ? FILES[ont.kinds[k].from].as ?? ont.kinds[k].from : "entered" }))
    .map((k) => ({ ...k, have: k.n > 0 }));
  const order = Object.keys(FILES), files = [...new Set(kinds.map((k) => k.from))].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((id) => {
    const f = FILES[id], rows = f.rows?.(inputs);
    return { id, name: f.name, icon: f.icon, n: rows?.length ?? null, file: f.file ? nameOf(inputs, f.file) : null, have: f.rows ? Boolean(rows?.length) : kinds.some((k) => k.from === id && k.have) };
  });
  // by the file each comes from, so the lines between them cross as little as they can; what it is about leads its own
  kinds.sort((a, b) => files.findIndex((f) => f.id === a.from) - files.findIndex((f) => f.id === b.from) || on.indexOf(a.kind) - on.indexOf(b.kind));
  const live = ont.describe().kinds.filter((k) => k.count && !on.includes(k.kind)).map((k) => k.plural);
  return { files, kinds, more: live, wires: [...kinds.map((k) => [`f:${k.from}`, `k:${k.kind}`, k.have]), ...kinds.map((k) => [`k:${k.kind}`, "b", k.have && whose])] };
}

export function wiringOf(own, { inputs, ont, shows = [], state = "ready", today = null }) {
  const d = drawn(standsOn(own, inputs, ont), { inputs, ont }, true);
  return { ...d, built: { name: own.name, state, today }, shows, wires: [...d.wires, ...shows.map((s, i) => ["b", `s:${i}`, s.on !== false && state === "on"])] };
}

/** Everything kept, on one drawing: each file once, each kind once, each piece of software with what it reads. At most `most` pieces, the rest counted. */
export function wholeWiring(kept, { inputs, ont, most = 8 }) {
  const shown = kept.slice(0, most), on = shown.map((k) => standsOn(k.own, inputs, ont));
  const d = drawn([...new Set(on.flat())], { inputs, ont }, true);
  const wires = [...d.wires.filter(([, to]) => to !== "b"), ...on.flatMap((ks, i) => ks.map((k) => [`k:${k}`, `b:${i}`, true]))];
  return { ...d, builds: shown.map((k) => ({ name: k.own.name, state: "on", today: k.today })), shows: [], wires, left: kept.length - shown.length };
}

export function planWiring(plan, { inputs, ont, name }) {
  const d = drawn((PLAN_ON[plan.id] ?? ["customer"]).filter((k) => ont.kinds[k]), { inputs, ont }, false);
  const shows = plan.start ? [{ icon: "list", name: "What you can use today", says: plan.start.say, href: plan.start.href, on: false }] : [];
  return { ...d, built: { name: name ?? upper(plan.would.split(",")[0]), state: "plan", today: null }, shows, wires: [...d.wires, ...shows.map((s, i) => ["b", `s:${i}`, false])] };
}

/** The value a line is followed for: what was paid on a bill, what was charged on an order, else what it came to. */
const VALUE = { supplier_bill: "unit_cost_usd", order_line: "unit_price_usd", order: "total_usd", payment: "amount_usd", price: "unit_price_usd", purchase_order: "qty", stock: "on_hand" };
const DAY = { supplier_bill: "date", order_line: "date", order: "date", payment: "paid", price: "from", purchase_order: "ordered", stock: null };

/** What a build works out over one link for the days before (an average, a middle, a total): { how, property, where } or null, the earliest stretch first. */
function beforeIn(spec, link, asOf) {
  const found = [];
  const walk = (x) => {
    if (!x || typeof x !== "object") return;
    for (const [how, y] of Object.entries(x)) {
      if (["avg", "median"].includes(how) && y?.path?.length === 1 && y.path[0] === link) {
        const where = (y.where ?? []).map((w) => (w.property === "date" ? { ...w, value: dayValue(w.value, asOf) } : w)), to = where.find((w) => w.property === "date" && w.op === "<")?.value;
        if (to) found.push({ how, property: y.property, where, to });
      }
      walk(y);
    }
  };
  walk(spec?.blocks);
  return found.sort((a, b) => a.to.localeCompare(b.to))[0] ?? null;
}
const HOLDS = { "=": (a, b) => a === b, "!=": (a, b) => a !== b, ">": (a, b) => a > b, ">=": (a, b) => a >= b, "<": (a, b) => a < b, "<=": (a, b) => a <= b };
const middle = (vs) => { const s = [...vs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/**
 * For each kind it reads: what it was before, worked out from the same lines the build worked it out from, and the newest
 * line. So "was $19.19" stands beside the nine bills it is the average of. A row that is itself a line of a file shows that line.
 */
export function traceOf(own, row, { inputs, ont }) {
  if (!row?.at) return null;
  const thing = ont.get(row.at.kind, row.at.key);
  if (!thing) return null;
  const on = standsOn(own, inputs, ont).filter((k) => k !== row.at.kind && VALUE[k]), lines = [], spec = toolOf(own, inputs);
  const who = (x) => x.supplier ?? x.account ?? null, unit = (kind, p) => ont.propertiesOf(kind)[p]?.unit ?? null;
  const at = (x) => { const src = ont.source(x, { max: 1 }); return { file: src.file, line: src.lines.at(-1)?.line ?? null }; };
  for (const l of ont.linksOf(row.at.kind).filter((x) => on.includes(x.to))) {
    if (lines.some((x) => x.kind === l.to)) continue;
    const day = DAY[l.to], value = VALUE[l.to], all = ont.linked(thing, l.link).filter((x) => typeof x[value] === "number" && x[value] > 0 && x.credit !== true).sort((a, b) => String(a[day] ?? "").localeCompare(String(b[day] ?? "")));
    if (!all.length) continue;
    const was = beforeIn(spec, l.link, ont.asOf);
    if (was) {
      const from = all.filter((x) => was.where.every((w) => HOLDS[w.op]?.(x[w.property], w.value && typeof w.value === "object" ? thing[w.value.outer] : w.value)));
      const vs = from.map((x) => x[was.property]);
      if (vs.length) lines.push({ kind: l.to, of: vs.length, how: was.how, ...at(from.at(-1)), day: from[0][day], to: from.at(-1)[day], who: new Set(from.map(who)).size === 1 ? who(from[0]) : null, value: was.how === "avg" ? vs.reduce((a, b) => a + b, 0) / vs.length : middle(vs), unit: unit(l.to, was.property) });
    }
    const last = all.at(-1);
    lines.push({ kind: l.to, ...at(last), day: last[day] ?? null, who: who(last), value: last[value], unit: unit(l.to, value) });
  }
  if (!lines.length) for (const x of ont.source(thing, { max: 4 }).lines.filter((y) => y.amount_usd != null || y.unit_usd != null)) lines.push({ kind: row.at.kind, file: ont.source(thing, { max: 1 }).file, line: x.line, day: x.date ?? null, who: x.what ?? x.who ?? null, value: x.amount_usd ?? x.unit_usd, unit: "$" });
  return { on: { kind: row.at.kind, key: row.at.key, title: thing._title }, lines, says: row.says };
}
