/**
 * Where a name on one of the owner's lists leads: its own page on their map (lib/owner_business.js), with what they buy,
 * what they pay, what they owe and their orders (a packing list prints from an order's page, a quote from the quote's).
 * Hagen's choice, 2026-12-21 ("The name opens its own page"), in place of a note drafted for each new name: Hubris writes
 * no message by itself.
 *
 *   withPages(shown, list, ont, inputs)   shown (Today's due lists, or Built's kept ones: { name, rows }), each row whose
 *                                 thing the map holds given `page`, its address. list is the owner's lists as stored
 *
 * A composed list's row says whose page it is (lib/own.js `at`): the first thing it names. Any other says what kind of thing it is by how its list was
 * made (an account, an item, a supplier, an order), never by a guess at its name. One the map doesn't hold, a name two
 * items share and a number two orders share get no address: no link, never a wrong one.
 * Pure: no clock, no storage. Server only.
 */
import { MEASURES, namedLists } from "./own.js";
import { businessHref, businessParams } from "./owner_business.js";
import { fold } from "./ontology.js";
import { TABLES } from "./model.js";
import { joinedRows } from "./resolve.js";

const KIND = { account: "customer", item: "item", supplier: "supplier", order: "order" };
/** The columns a query's row is named by when it isn't grouped, as lib/own.js queryRows picks the first it has. */
const NAMED_BY = ["account", "item", "supplier", "order", "po"];
const ITEM_READINGS = new Set(["running_low"]);

/** What a row of this list names, as [kind, name], or null: nothing with a page (a week, a purchase order). */
function thingOf(o, who) {
  if (MEASURES[o.measure]) return [KIND[MEASURES[o.measure].of], who];
  // "a supplier · the item it raised": the item, whose page says the supplier too
  if (o.reading === "supplier_rises") { const at = who.indexOf(" · "); return at < 0 ? null : ["item", who.slice(at + 3)]; }
  if (o.reading) return [ITEM_READINGS.has(o.reading) ? "item" : "customer", who];
  const q = o.query;
  if (!q) return null;
  const grouped = q.group_by?.length ? q.group_by : null;
  if (!grouped) {
    // measures with no group are one row, the whole business
    if (q.measures?.length) return null;
    const cols = q.fields?.length ? q.fields : Object.keys(TABLES[q.table]?.fields ?? {});
    const by = NAMED_BY.find((k) => cols.includes(k));
    return KIND[by] ? [KIND[by], who] : null;
  }
  const parts = who.split(" · "), i = grouped.findIndex((g) => KIND[g]);
  // a name with " · " of its own would shift the parts
  return i < 0 || parts.length !== grouped.length ? null : [KIND[grouped[i]], parts[i]];
}

/** What the map holds of a kind, by key and, for orders, by number: null where two share one, since neither is its page. */
function heldOf(ont, kind) {
  const keys = new Map(), numbers = new Map();
  for (const x of ont.things(kind)) {
    keys.set(x._key, keys.has(x._key) ? null : x._key);
    if (kind === "order") { const n = fold(x.order); numbers.set(n, numbers.has(n) ? null : x._key); }
  }
  return { keys, numbers };
}

/**
 * Every name an item goes by in any file, with the item or items it is there: a row carries the item's name and not its
 * code, and a name can be one item's today, another's last year, and a third's code.
 */
function itemNames(inputs, ont, items) {
  const names = new Map(), add = (name, key) => { const k = fold(name); names.set(k, (names.get(k) ?? new Set()).add(key)); };
  const joined = new Map();
  for (const j of ont.joined) if (j.kind === "item") joined.set(fold(j.from), [...(joined.get(fold(j.from)) ?? []), fold(j.to)]);
  // read as the lists read them: with the names the owner said are one already made one
  const read = joinedRows(inputs);
  for (const r of [read.rows, read.bills, read.pos, read.sheet].flatMap((x) => x ?? [])) {
    if (!r.what) { if (r.code) add(r.code, fold(r.code)); continue; }
    if (r.code) { add(r.what, fold(r.code)); continue; }
    // a line with no code is the item its name was joined to, by the pipeline or by the owner, or the item by that name
    for (const key of [...(joined.get(fold(r.what)) ?? []), ont.same("item", r.what)]) if (items.has(key)) add(r.what, key);
  }
  return names;
}

/** What one map's names lead to, kept beside that map: Home asks for its lists' pages more than once. */
const reads = new WeakMap();
function readOf(ont, inputs) {
  const fresh = { inputs, kinds: new Map(), names: null };
  if (!ont) return fresh;
  if (reads.get(ont)?.inputs !== inputs) reads.set(ont, fresh);
  return reads.get(ont);
}

export function withPages(shown, list, ont, inputs) {
  const made = new Map(namedLists(list).map((o) => [o.name, o]));
  const read = readOf(ont, inputs), held = (kind) => read.kinds.get(kind) ?? read.kinds.set(kind, heldOf(ont, kind)).get(kind);
  const page = (o, r) => {
    const [kind, name] = (r.at ? [r.at.kind, r.at.key ?? r.at.name] : thingOf(o, String(r.who))) ?? [];
    if (!kind || !name) return null;
    let key;
    if (r.at?.key) key = name;
    else if (kind === "item") {
      read.names ??= itemNames(inputs, ont, held("item").keys);
      const keys = read.names.get(fold(name));
      if (keys?.size !== 1) return null;
      [key] = keys;
    } else key = kind === "order" ? held(kind).numbers.get(fold(name)) : ont.same(kind, name);
    if (!held(kind).keys.get(key)) return null;
    const to = businessHref({ thing: kind, key });
    // an address is read back only so far (businessParams): a name too long for one gets no link, not an empty page
    return businessParams(to).key === key ? to : null;
  };
  const plain = ({ at, ...row }) => row;
  return (shown ?? []).map((w) => {
    const o = made.get(w.name);
    // one shown from its version before its last change (lib/own.js keptResult) may name another kind of thing now
    if (!w.rows?.length) return w;
    return { ...w, rows: w.rows.map((r) => { const to = o && ont && !w.recalled ? page(o, r) : null; return to ? { ...plain(r), page: to } : plain(r); }) };
  });
}
