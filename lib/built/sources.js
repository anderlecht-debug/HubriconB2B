/**
 * Which of the owner's files each figure on their map comes from (docs/build/BUILDER.md, section 3), so a piece never says "from sales.csv" over a
 * cost that a supplier's bill gave.
 *
 *   sourcesOf(map, kind, properties)     { file, of: { property: "bills.csv" } }. file: the one that holds true of all of them, or null when there
 *                                        is no such one
 *
 * FROM says it by the kind of file, for every property of every kind: sources.test.mjs takes each file away and changes it, on a business that has
 * them all, and holds this to what moved. A property left out comes from the file its kind does.
 */
const S = "sales", B = "bills", C = "count", P = "orders", H = "here";
export const KIND_FROM = { customer: S, item: S, price: S, order: S, order_line: S, payment: S, supplier: B, supplier_bill: B, stock: C, purchase_order: P };
export const FROM = {
  customer: { kind: [H], terms_days: [H] },
  item: { last_cost_usd: [B], margin_pct: [S, B], supplier: [B, C], product_line: [H], list_price_usd: [H] },
  supplier: { supplier: [B, P, C], items: [B, P, C, S], lead_days: [P], open_orders: [P, B] },
  stock: { supplier: [B, C, P], on_hand: [C, B, S, P], a_week: [S], trend: [S], days_left: [C, B, S, P], running_low: [C, B, S, P], on_order: [P, B, C], order_qty: [C, B, S, P] },
  purchase_order: { open: [P, B], to_come: [P, B] },
};
const HERE = "set in Hubricon", FILE = { [S]: "invoices", [B]: "bills", [C]: "sheet", [P]: "pos" };
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? null);
const held = (map, s) => (s === S ? map.read?.rows : s === B ? map.read?.bills : s === C ? map.read?.sheet : map.read?.pos)?.length > 0;

export function sourcesOf(map, kind, properties) {
  const def = map.kinds[kind]; if (!KIND_FROM[kind]) return { file: def?.entered || def?.own ? "entered in Hubricon" : null, of: {} };
  // where the kind's own file is a connection, or more than one, it says so of itself (lib/ontology.js source)
  const first = map.things(kind)[0], named = (s) => (s === H ? HERE : (s === KIND_FROM[kind] && s !== C && first ? map.source(first, { max: 1 }).file : null) ?? map.files[FILE[s]]);
  const set = new Set(map.things(kind).flatMap((x) => Object.keys(x._edited ?? {})));
  const of = Object.fromEntries(properties.map((p) => {
    const from = FROM[kind]?.[p] ?? [KIND_FROM[kind]], there = from.filter((s) => s === H || held(map, s));
    return [p, list([...new Set([...(there.length ? there : from.slice(0, 1)).map(named), ...(set.has(p) ? [HERE] : [])])])];
  }));
  const all = [...new Set(Object.values(of))];
  return { file: all.length === 1 ? all[0] : null, of };
}
