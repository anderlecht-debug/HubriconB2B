/**
 * The rows behind one box of a build's drawing (docs/build/BUILD.md, "How it's built"): press a file and its own lines show, the ones this
 * piece of software reads first; press a kind of thing and the ones on the list come first. What Palantir's pipeline screen does
 * for each step of a pipeline.
 *
 *   boxOf(id, { w, rows, of, inputs, ont, asOf, href })   { name, icon, from, columns, rows: [{ cells, at, here }], total, lined, href, empty } or null
 *        id: "f:<file>" or "k:<kind>" (lib/build_map.js); w: the drawing; rows: the list's own rows, each on a thing; of: the
 *        kind of thing the list is of
 *   firstBox(w)      the box that is open before one is pressed: the file still missing, else the last, the
 *                    one most particular to it (every list reads the invoices; a supplier's rise is read off the bills)
 *
 * ont is the map of whoever looks (lib/access.js veil), so a figure they may not see is not on it. Pure: no clock, no storage, no network.
 */
import { tile } from "./icons.js";
import { fold } from "./ontology.js";
import { lettered, spelled } from "./spelled.js";

const MOST = 12;
/** The lines of each file as the map holds them, and what is read off one. */
const LINES = { invoices: "order_line", bills: "supplier_bill", "purchase orders": "purchase_order", "stock count": "stock" };
const SHOW = {
  order_line: ["order", "date", "account", "item", "qty", "unit_price_usd"], return: ["number", "date", "account", "item", "qty", "amount_usd"], supplier_bill: ["bill", "date", "supplier", "item", "unit_cost_usd"], purchase_order: ["po", "ordered", "supplier", "item", "qty"],
  stock: ["item", "counted", "on_hand", "days_left"], customer: ["account", "last_order", "orders", "spend_usd"], item: ["item", "supplier", "last_cost_usd", "last_price_usd"], order: ["order", "date", "account", "due", "total_usd"],
  price: ["account", "item", "unit_price_usd", "from"], payment: ["account", "order", "paid", "amount_usd"], supplier: ["supplier", "items", "last_bill", "spend_usd"], quote: ["quote", "date", "account", "total_usd", "status"],
};
const NAME = { account: "Customer", left_usd: "Left to pay", past_due_usd: "Past due", po: "Order", bill: "Bill", order: "Invoice", number: "Credit", date: "Day", item: "Item", supplier: "Supplier", qty: "How many", unit_price_usd: "Price each", unit_cost_usd: "Cost each", ordered: "Ordered", counted: "Counted", on_hand: "On the shelf", days_left: "Days left", last_order: "Last order", orders: "Orders", spend_usd: "Spent with you",
  last_cost_usd: "You pay", last_price_usd: "You sell it at", due: "Due", total_usd: "Amount", from: "Since", paid: "Paid", amount_usd: "Amount", quote: "Quote", status: "Now", items: "Items", last_bill: "Last bill" };
const DAY = { order_line: "date", return: "date", supplier_bill: "date", purchase_order: "ordered", stock: "counted", order: "date", payment: "paid", quote: "date", price: "from" };

export const firstBox = (w) => { const f = w.files.find((x) => !x.have) ?? w.files.findLast((x) => x.id !== "entered") ?? w.files[0]; return f ? `f:${f.id}` : w.kinds[0] ? `k:${w.kinds[0].kind}` : null; };

export function boxOf(id, { w, rows = [], of = null, inputs, ont, asOf, href = () => "#" }) {
  const [sort, ...rest] = String(id ?? "").split(":"), what = rest.join(":");
  const file = sort === "f" ? w.files.find((f) => f.id === what) : null, k = sort === "k" ? w.kinds.find((x) => x.kind === what) : null;
  if (!file && !k) return null;
  const kind = k?.kind ?? LINES[file.id] ?? w.kinds.find((x) => x.from === file.id)?.kind ?? null, def = kind && !ont.hides?.(kind) ? ont.kinds[kind] : null;
  const head = { name: file ? file.name : k.name, icon: tile(file ? file.icon : k.kind), from: file ? file.file ?? "" : `${(k.n ?? 0).toLocaleString("en-US")} on your map`, asOf };
  if (!def || (file && !file.have)) return { ...head, columns: [], rows: [], total: 0, lined: false, empty: file && !file.have ? `${file.says ?? "Not in yet"}. Send it and its lines show here.` : "Nothing here yet." };
  const props = ont.propertiesOf(kind), show = (SHOW[kind] ?? [def.keyProp, ...Object.keys(props)]).filter((p, i, a) => p && Object.hasOwn(props, p) && a.indexOf(p) === i && !ont.hides?.(kind, p)).slice(0, 6);
  // what the list has on it comes first: the thing itself, or the lines that name it
  const on = rows.map((r) => (r.on?.key ? ont.get(r.on.kind, r.on.key) : null)).filter(Boolean), keys = new Set(on.map((x) => `${x._kind ?? of} ${x._key}`)), rank = new Map();
  on.forEach((x, i) => { for (const p of [x.code, x.item, x.account, x.supplier]) if (p && !rank.has(fold(p))) rank.set(fold(p), i); });
  const all = ont.things(kind), subject = of === "item" || of === "stock" ? ["code", "item"] : of === "supplier" ? ["supplier"] : of === "customer" || of === "order" ? ["account"] : ["code", "item", "account"];
  const at = (x) => (keys.has(`${kind} ${x._key}`) ? on.findIndex((y) => y._key === x._key) : Math.min(...subject.map((p) => (x[p] ? rank.get(fold(x[p])) ?? Infinity : Infinity))));
  const day = DAY[kind], placed = all.map((x) => ({ x, at: at(x) })).sort((a, b) => (a.at === b.at ? 0 : a.at - b.at) || String((day && b.x[day]) ?? "").localeCompare(String((day && a.x[day]) ?? "")));
  // one line of each thing on the list before a second of any, so more of them are seen
  const seen = new Set(), first = placed.filter((p) => Number.isFinite(p.at) && !seen.has(p.at) && seen.add(p.at)), top = [...first, ...placed.filter((p) => !first.includes(p))].slice(0, MOST);
  const place = (x) => { const s = ont.source(x, { max: 1 }), l = s.lines.at(-1); return l == null ? s.file ?? "" : typeof l.line === "string" ? l.line : `Line ${Number(l.line).toLocaleString("en-US")}`; };
  return { ...head, columns: show.map((p) => ({ by: p, label: NAME[p] ?? lettered(spelled(p.replace(/_usd$/, ""))).replace(/^./, (c) => c.toUpperCase()), unit: props[p].unit ?? null, type: props[p].type })),
    rows: top.map(({ x, at: n }) => ({ cells: show.map((p) => x[p] ?? null), at: file ? place(x) : "", here: Number.isFinite(n) })), total: all.length, lined: Boolean(file), href: href({ thing: kind }) };
}
