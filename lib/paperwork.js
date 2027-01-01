/**
 * Paperwork for a whole list (docs/build/DOCUMENTS.md, "For a whole list"): from the rows of a list or a kind of thing, a
 * page for each one that needs one. One purchase order a supplier from what is running low, one statement a customer,
 * one job sheet a job, and for a kind only this business keeps, a sheet each. lib/document.js fills one page from one
 * thing; this says which things, checks what the owner changed, and keeps that it was made. Drawn by lib/owner_paperwork.js.
 *
 *   PAPERWORK                           each kind of paperwork: { name, of (the kinds of thing it is made from), doc? }
 *   paperworkOf(kind, ont)              the ids of those that can be made from this kind of thing
 *   targetsOf(id, kind, keys, ont)      { targets: [{ key, title, says, on }], left: [words], kind } the things a page each is
 *                                       for (keys null: every one of the kind); on: ticked to begin with
 *   orderRows(inputs, ont, { kind, keys })   { suppliers: [{ key, supplier, lead_days, rows }], none, unread, counted } what
 *                                       could go on purchase orders, by supplier; none: items with no supplier on file
 *                                       qty: a Map of item key to how many, over the map's own (lib/buying.js)
 *   makeOrders(inputs, asked, ctx)      purchase orders kept: { setup, run, log, said } or { say }. ctx.worked(mode, keys):
 *                                       how many of each the screen would say now, set beside what it said when opened. They count as on their
 *                                       way from then on (lib/made_orders.js), so the same shortage is not ordered twice
 *   makePages(inputs, asked, ctx)       any other paperwork kept as made: the same
 *   takeBack(inputs, n, ctx)            a purchase order that was never sent, no longer counted: { setup, log, said } or { say }
 *   orderPage(order, { business })      one purchase order filled, in the shape lib/document_page.js draws
 *   sheetOf(kind, ont)                  the sheet of a kind of the business's own, as a checked document
 *
 *   sayComing(inputs, asked, ctx)       what the owner says is already on its way from a supplier whose orders are on no file
 *
 * Kept in setup.paperwork: { n, orders, runs, words, coming }. n counts up and is never given again.
 * Nothing here sends anything. Pure: no clock, no storage, no network.
 */
import { OFF_PAPERS } from "./off_screen.js";
import { bare } from "./ai_words.js";
import { DOCUMENTS, checkDocument } from "./document.js";
import { daySaid, printed } from "./document_page.js";
import { idKey } from "./paper.js";
import { AMOUNTS } from "./order_amounts.js";
import { cameOf } from "./came.js";
import { boxesSaid } from "./units.js";
import { unitSaid } from "./unit_words.js";
import { comingSaid, countSaid, lapsesOn, madeOrders } from "./made_orders.js";
import { mayTake } from "./ontology.js";
import { joinedRows, resolveInputs } from "./resolve.js";

export const PAPERWORK = {
  purchase_order: { name: "purchase order", of: ["stock", "item", "supplier"], ask: "Make purchase orders" },
  statement: { name: "statement", doc: "statement", of: ["customer", "order"], ask: "Make statements", note: "How to pay, on every one" },
  packing_list: { name: "packing list", doc: "packing_list", of: ["order"], ask: "Make packing lists", note: "A note on every one" },
  quote: { name: "quote", doc: "quote", of: ["quote"], ask: "Print quotes", note: "A note on every one" },
  job_sheet: { name: "job sheet", doc: "job_sheet", of: ["job"], ask: "Make job sheets", note: "A note on every one" },
  sheet: { name: "sheet", of: [], ask: "Make a sheet for each", note: "A note on every one" },
};
/** The most pages made in one go, lines on one purchase order, and what is kept of what was made. */
export const MAX_PAGES = 100, MAX_ORDER_LINES = 200, MAX_ORDERS_KEPT = 300, MAX_RUNS_KEPT = 60;
const MAX_SHIP = 300, MAX_WORDS = 500, MAX_PO = 30;

const n = (x) => Number(x).toLocaleString("en-US");
export const count = (x, one) => `${n(x)} ${one}${x === 1 ? "" : "s"}`;
const usd = (v) => printed(v, { unit: "$" });
const tidy = (s, max) => (["string", "number"].includes(typeof s) ? String(s).replace(/[\u0000-\u001f\u007f\s]+/g, " ").trim().slice(0, max) : "");
/** Words typed over several lines (an address), kept as lines. */
const lines = (s, max) => (typeof s === "string" ? s.replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, max) : "");
function paperwork(setup) {
  const p = setup?.paperwork && typeof setup.paperwork === "object" ? setup.paperwork : {};
  return { ...p, n: Number.isInteger(p.n) ? p.n : 0, orders: madeOrders(setup), runs: (Array.isArray(p.runs) ? p.runs : []).filter((r) => r && Array.isArray(r.keys)), words: p.words && typeof p.words === "object" ? p.words : {} };
}
/** Who may change it: it prints on the owner's own purchase orders too. */
export const mayWriteTop = (role) => mayTake(role, "edit");
/** The address as sent, from someone who may change what is on file; anyone else's leaves it as it is. */
const topOf = (kept, asked, seat) => (mayWriteTop(seat.role) && typeof asked?.from === "string" ? lines(asked.from, MAX_SHIP) : kept.from ?? "");
/** The business's own address, phone and email, printed under its name on every page: typed once, kept for the next. */
export const letterheadOf = (setup) => lines(paperwork(setup).from, MAX_SHIP);

export const paperworkOf = (kind, ont) => (ont.kinds[kind]?.own ? ["sheet"] : Object.keys(PAPERWORK).filter((id) => PAPERWORK[id].of.includes(kind) && !OFF_PAPERS.has(id)));

/** A kind of the business's own, one page each: everything kept of it this person may see, and room to write. */
export function sheetOf(kind, ont) {
  const def = ont.kinds[kind], show = Object.keys(def.fields).filter((p) => p !== def.keyProp && !ont.hides?.(kind, p)).map((p) => ({ property: p, label: p.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) }));
  const facts = [];
  for (let i = 0; i < Math.min(show.length, 40); i += 8) facts.push({ block: "facts", show: show.slice(i, i + 8) });
  const c = checkDocument({ name: `${def.name} sheet`.slice(0, 60), title: def.name, of: kind, reader: "owner", blocks: [...facts, { block: "blank", label: "Notes", hint: "anything to write down", ruled: true, tall: true }, { block: "blank", label: "Checked by", hint: "name and day", ruled: true }] }, ont);
  if (c.say) throw new Error(`a sheet for ${kind}: ${c.say}`);
  return c.document;
}
export const documentFor = (id, kind, ont) => (id === "sheet" ? sheetOf(kind, ont) : DOCUMENTS[PAPERWORK[id].doc]);

/** Each thing's last page of this kind, by its key: the day it was made. */
function lastMade(setup, id, kind) {
  const last = new Map();
  for (const r of paperwork(setup).runs) if (r.doc === id && r.kind === kind) for (const k of r.keys) last.set(k, r.day);
  return last;
}

/** A thing of a kind of their own in a line: the first of what is kept on it that this person may see, by their own names for it. */
function brief(kind, x, ont) {
  const def = ont.kinds[kind], has = Object.entries(def.fields).filter(([p]) => p !== def.keyProp && x[p] != null && x[p] !== "" && String(x[p]) !== String(x._title) && !ont.hides?.(kind, p)).slice(0, 3);
  return has.length ? `${has.map(([p, f]) => `${p.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())}: ${tidy(printed(x[p], f), 60)}`).join(", ")}.` : "";
}

export function targetsOf(id, kind, keys, ont, setup = null) {
  const found = keys ? [...new Set(keys)].map((k) => ont.get(kind, k)).filter(Boolean) : ont.things(kind), left = [];
  const made = (k, x) => { const d = lastMade(setup, id, k).get(x._key); return d ? ` Made ${daySaid(d)}.` : ""; };
  if (id === "statement") {
    const who = kind === "customer" ? found : [...new Set(found.map((o) => ont.get("customer", o.account)).filter(Boolean))];
    if (!ont.things("order").some((o) => o.open != null)) return { kind: "customer", targets: [], left: ["Hubris can't tell which invoices are paid yet. Send an invoice export with paid dates or balances and this fills."] };
    const targets = who.flatMap((c) => {
      const all = ont.linked(c, "places", { back: true }), open = all.filter((o) => o.open === true), unpaid = open.filter((o) => !(o.left_usd < 0));
      if (!unpaid.length) return [];
      // a credit the files neither mark used nor still open can't be taken off, so it is said
      const unsure = all.filter((o) => o.open == null && o.total_usd < 0).map((o) => o.order);
      const owed = Math.round(open.reduce((t, o) => t + (o.left_usd ?? 0), 0) * 100) / 100, late = Math.max(0, ...open.filter((o) => o.left_usd > 0).map((o) => o.days_past_due ?? 0));
      return [{ key: c._key, title: c._title, owed, says: `${count(unpaid.length, "invoice")} open, ${usd(owed)}${unpaid.length < open.length ? ` after ${usd(-open.filter((o) => o.left_usd < 0).reduce((t, o) => t + o.left_usd, 0))} credited` : ""}.${late ? ` The oldest was ${count(late, "day")} past due on ${daySaid(ont.asOf)}.` : ""}${unsure.length ? ` Your files don't say if ${unsure.length === 1 ? `credit ${unsure[0]} is` : `${unsure.length} credits are`} used, so ${unsure.length === 1 ? "it is" : "they are"} not taken off.` : ""}${made("customer", c)}`, on: owed > 0 && (Boolean(keys) || late > 0) }];
    }).sort((a, b) => b.owed - a.owed);
    if (who.length > targets.length) left.push(`${count(who.length - targets.length, "customer")} left off, with nothing open in your files.${ont.waits ? ` ${ont.waits}` : ""}`);
    return { kind: "customer", targets, left };
  }
  const say = {
    packing_list: (o) => `${o.account}, ${daySaid(o.date)}.`,
    quote: (q) => `${q.account}, ${daySaid(q.date)}, ${usd(q.total_usd)}.`,
    job_sheet: (j) => `${j.account}${j.qty == null ? "" : `, ${n(j.qty)}`}${j.what || j.item ? ` of ${j.what ?? j.item}` : ""}, due ${daySaid(j.due)}.${j.done || j.status === "done" ? " Done." : ""}`,
    sheet: (x) => brief(kind, x, ont),
  }[id];
  const finished = (x) => (id === "job_sheet" ? Boolean(x.done) || x.status === "done" : id === "quote" ? x.status !== "open" : false);
  const theirs = keys ? found : found.filter((x) => !finished(x));
  if (theirs.length < found.length) left.push(id === "quote" ? `${count(found.length - theirs.length, "quote")} left off, already won or lost.` : `${count(found.length - theirs.length, "job")} left off, already done.`);
  const day = { packing_list: "date", quote: "date", job_sheet: "due" }[id];
  // the newest orders and quotes first, and the job due soonest
  const sorted = keys || !day ? theirs : [...theirs].sort((a, b) => (id === "job_sheet" ? 1 : -1) * String(a[day] ?? "").localeCompare(String(b[day] ?? "")));
  return { kind, targets: sorted.map((x) => ({ key: x._key, title: id === "packing_list" ? x.order : id === "job_sheet" ? x.job : id === "quote" ? x.quote : x._title, says: `${say(x)}${made(kind, x)}`, on: Boolean(keys) || id === "job_sheet", last: lastMade(setup, id, kind).get(x._key) ?? "" })), left };
}

// ── purchase orders ──
/** What one box is billed at, from the price of one: to the cent where it was one. */
const perBox = (each, n) => { const v = each * n, cent = Math.round(v * 100) / 100; return Math.abs(v - cent) <= n * 1e-6 ? cent : each6(v); };
const each6 = (v) => Math.round(v * 1e6) / 1e6;
/** What a supplier last billed for one, from its bills alone. Bills are kept to the cent, so a price inside a cent is read from the amount. */
function billedBy(ont) {
  const by = new Map();
  for (const b of ont.things("supplier_bill")) {
    if (b.credit) continue;
    const item = ont.linked(b, "bill_item")[0]?._key, k = `${ont.same("supplier", b.supplier)}|${item}`, was = by.get(k);
    if (!item || (was && was.date > b.date)) continue;
    const over = b.qty > 0 && b.amount_usd > 0 ? b.amount_usd / b.qty : null;
    const each = over != null && b.unit_cost_usd != null && Math.abs(over - b.unit_cost_usd) <= 0.005 + 1e-9 && Math.abs(b.unit_cost_usd * b.qty - b.amount_usd) > 0.005 ? Math.round(over * 1e4) / 1e4 : b.unit_cost_usd ?? (over == null ? null : Math.round(over * 1e4) / 1e4);
    by.set(k, { date: b.date, each, what: b.item ?? null });
  }
  return by;
}

/** The purchase orders with what has come of each (lib/came.js), read from the files as the map reads them. */
export const ordersRead = (inputs, asOf = null) => cameOf(inputs?.setup?.resolve === false ? joinedRows(inputs) : resolveInputs(joinedRows(inputs)).inputs, asOf);

export function orderRows(all, ont, { kind = "stock", keys = null, qty = null } = {}) {
  // the files as this person may see them, where the map is theirs (lib/access.js)
  const inputs = ont.given ?? all;
  // bought by the box and sold by the one: how many are in a box, for the price of one and what the supplier is told
  const per = ordersRead(inputs, ont.asOf).per ?? new Map();
  const low = ont.things("stock").filter((s) => s.order_qty > 0 || (!AMOUNTS.on && s.running_low)), stockOf = new Map(ont.things("stock").map((s) => [s._key, s]));
  const supplierOf = (item, s) => (item._edited?.supplier ? item.supplier : s?.supplier ?? item.supplier) || null;
  const itemFor = (s) => ont.linked(s, "stocked")[0] ?? null;
  let items;
  if (!keys || kind === "supplier") {
    const only = keys && new Set(keys.map((k) => ont.get("supplier", k)?._key).filter(Boolean));
    items = low.map(itemFor).filter((i) => i && (!only || only.has(ont.same("supplier", supplierOf(i, stockOf.get(i._key))))));
  } else items = keys.map((k) => (kind === "stock" ? (stockOf.has(k) ? itemFor(stockOf.get(k)) : null) : ont.get("item", k))).filter(Boolean);
  const billed = billedBy(ont), coming = new Map();
  for (const p of ordersRead(inputs, ont.asOf).pos ?? []) if (p.made && !p.received && !p.lapsed) {
    const item = ont.get("item", p.code ?? p.what)?._key;
    if (item) coming.set(item, [...(coming.get(item) ?? []), { po: p.po, day: p.ordered, qty: p.qty }]);
  }
  const by = new Map(), none = [];
  let unread = 0;
  for (const item of new Set(items)) {
    const s = stockOf.get(item._key) ?? null, supplier = supplierOf(item, s), waits = coming.get(item._key) ?? [];
    if (!supplier) { none.push({ key: item._key, item: item.item }); continue; }
    const key = ont.same("supplier", supplier), them = ont.get("supplier", key), last = billed.get(`${key}|${item._key}`);
    const asked = qty?.get(item._key) ?? s?.order_qty ?? null;
    if (asked == null) unread++;
    // what they bill it as is what prints; its own name is kept beside it, to be found by
    const row = { key: item._key, item: item.item, code: item.code ?? null, prints: last?.what ?? item.item, on_hand: s?.on_hand ?? null, days_left: s?.days_left ?? null,
      on_order: s?.on_order != null ? Math.round(s.on_order * 1e3) / 1e3 : (waits.length ? waits.reduce((t, w) => t + w.qty, 0) : null), order_qty: asked > 0 ? asked : null, each: last?.each ?? null, waits };
    const box = per.get(item.code) ?? per.get(item.item);
    if (box?.n > 1) Object.assign(row, { box: { n: box.n, word: unitSaid(box.word) ?? "box", each: last?.each == null ? null : perBox(last.each, box.n) } });
    const g = by.get(key) ?? by.set(key, { key, supplier: them?.supplier ?? supplier, lead_days: them?.lead_days ?? null, rows: [] }).get(key);
    // a supplier their AI put on the item, said over the paper that goes to them
    if (item._ai?.includes("supplier") && supplier === item.supplier) g.ai = true;
    g.rows.push(row);
  }
  const soonest = (r) => r.days_left ?? Infinity;
  const suppliers = [...by.values()].map((g) => ({ ...g, rows: g.rows.sort((a, b) => Number(b.order_qty > 0) - Number(a.order_qty > 0) || soonest(a) - soonest(b) || a.item.localeCompare(b.item)) }))
    .sort((a, b) => soonest(a.rows[0]) - soonest(b.rows[0]) || a.supplier.localeCompare(b.supplier));
  return { suppliers, none, unread, counted: stockOf.size > 0 };
}

/** The numbers already given to an order: in their own purchase orders, and here. */
const numbersIn = (inputs) => new Set([...(inputs.pos ?? []).map((p) => p.po), ...madeOrders(inputs.setup).map((o) => o.po)].filter(Boolean).map(idKey));
/** The next free numbers for some orders, PO-1 and on: never one already in their files. */
export function nextNumbers(inputs, many) {
  const used = numbersIn(inputs), out = [];
  for (let i = madeOrders(inputs.setup).length + 1; out.length < many; i++) if (!used.has(idKey(`PO-${i}`))) out.push(`PO-${i}`);
  return out;
}

/** A quantity or a price as typed: 1,200 or 2.50. null when empty, NaN when it is not one. */
const number = (v, decimals) => { const t = tidy(v, 30).replace(/^\$\s*/, ""); if (!t) return null; return (/^(\d+|\d{1,3}(,\d{3})+)?(\.\d+)?$/.test(t) && /\d/.test(t) && (t.split(".")[1] ?? "").length <= decimals ? Number(t.replace(/,/g, "")) : NaN); };
const amount = (l) => (l.each == null ? null : Math.round(l.qty * l.each * 100) / 100);

/** The orders that may go when there is no more room: the oldest that no longer count for anything. */
function room(orders, more, day) {
  const all = [...orders, ...more];
  while (all.length > MAX_ORDERS_KEPT) { const i = all.findIndex((o) => o.back || lapsesOn(o) < day); if (i < 0 || i >= orders.length) return null; all.splice(i, 1); }
  return all;
}

export function makeOrders(inputs, asked, { ont, seat, day, worked = null }) {
  if (!mayTake(seat.role, "make_purchase_orders")) return { say: "The owner or a manager makes the purchase orders." };
  const given = (Array.isArray(asked?.orders) ? asked.orders : []).filter((o) => Array.isArray(o?.lines) && o.lines.length);
  if (!given.length) return { say: "Tick at least one item to order." };
  if (given.length > MAX_PAGES) return { say: `That is ${count(given.length, "purchase order")}. Make up to ${MAX_PAGES} at a time.` };
  // worked out again on the files as they stand, so what is kept is what the owner saw or they see it again
  const now = new Map(orderRows(inputs, ont, { kind: "item", keys: given.flatMap((o) => o.lines.map((l) => tidy(l?.key, 300))) }).suppliers.flatMap((g) => g.rows.map((r) => [r.key, { ...r, g }])));
  const setup = inputs.setup ?? {}, kept = paperwork(setup), used = numbersIn(inputs), seen = new Set(), sent = new Set(), orders = [];
  const end = ont.asOf && ont.asOf < day ? ont.asOf : day, run = kept.n + 1, ship = lines(asked.ship, MAX_SHIP), note = lines(asked.note, MAX_WORDS), from = topOf(kept, asked, seat);
  const again = (say) => ({ say, stale: true });
  // a newer count, sale or bill moves the number as surely as an order does: one that would now differ is shown again
  const counts = worked && given.some((o) => o.lines.some((l) => l?.worked !== undefined)) ? worked(asked.mode === "week" ? "week" : "list", [...now.keys()]) : null;
  for (const o of given) {
    const po = tidy(o.po, MAX_PO + 1), key = tidy(o.supplier, 300), out = [];
    if (o.lines.length > MAX_ORDER_LINES) return { say: `One purchase order holds up to ${MAX_ORDER_LINES} lines. Untick some and order them next.` };
    for (const l of o.lines) {
      const k = tidy(l?.key, 300), r = now.get(k), qty = number(l?.qty, 3), each = seat.costs ? number(l?.each, 6) : null, at = { key: k };
      if (!r || r.g.key !== key) return again("What you buy from this supplier changed since you opened this. Open it again to see it as it is now.");
      if (sent.has(k)) return { say: `${r.item} is on here twice.`, at };
      sent.add(k);
      if (!(qty > 0) || qty > 1e7) return { say: `How many of ${r.item}? Type a number over 0.`, at };
      if (Number.isNaN(each) || each > 1e7) return { say: `The price of ${r.item} is a number, like 2.50. Leave it empty to leave it off.`, at };
      // another order for it was made, or some of it arrived, while this was open
      if ((number(l?.on_order, 3) ?? 0) !== Math.round((r.on_order ?? 0) * 1e3) / 1e3) return again(`${r.item} has ${n(r.on_order ?? 0)} on order now, which changed since you opened this. Open it again so nothing is ordered twice.`);
      if (counts && l?.worked !== undefined) {
        const was = number(l.worked, 3) ?? 0, is = counts.get(k) ?? 0;
        if (was !== is) return again(`${r.item} now works out to ${is > 0 ? n(is) : "nothing to order"}, not ${was > 0 ? n(was) : "nothing"}: your files changed since you opened this. Nothing was made.`);
      }
      out.push({ ...(r.code ? { code: r.code } : {}), what: r.prints, ...(r.prints !== r.item ? { item: r.item } : {}), qty, ...(r.box ? { box: { n: r.box.n, word: r.box.word } } : {}), ...(each == null ? {} : { each: each6(each) }) });
    }
    const { g } = now.get(tidy(o.lines[0].key, 300));
    if (!po || po.length > MAX_PO) return { say: `Give the order to ${g.supplier} a number of up to ${MAX_PO} letters and digits.`, at: { supplier: key } };
    if (!idKey(po) || used.has(idKey(po)) || seen.has(idKey(po))) return { say: `The number ${po} is taken. Give the order to ${g.supplier} another.`, at: { supplier: key } };
    seen.add(idKey(po));
    orders.push({ n: run + orders.length, run, po, supplier: bare(g.supplier), ...(g.ai ? { ai: ["supplier"] } : {}), day, since: end, ...(g.lead_days == null ? {} : { lead_days: g.lead_days }), ...(ship ? { ship } : {}), ...(note ? { note } : {}), lines: out });
  }
  const all = room(kept.orders, orders, day);
  if (!all) return { say: `Hubris keeps ${MAX_ORDERS_KEPT} purchase orders that are still on their way, and that is all of them. Take back the ones that were never sent.` };
  const many = orders.reduce((t, o) => t + o.lines.length, 0);
  return { run, setup: { ...setup, paperwork: { ...kept, from, n: run + orders.length, orders: all, words: { ...kept.words, purchase_order: { ship, note } } } },
    log: { what: "paperwork_made", detail: { doc: "purchase_order", run, orders: orders.map((o) => ({ po: o.po, supplier: o.supplier, lines: o.lines.length })), who: seat.role, day, ...(from !== (kept.from ?? "") ? { address: from } : {}) } },
    said: `Made: ${count(orders.length, "purchase order")}, ${count(many, "line")} in all.` };
}

export function takeBack(inputs, which, { seat, day }) {
  if (!mayTake(seat.role, "make_purchase_orders")) return { say: "The owner or a manager takes a purchase order back." };
  const setup = inputs.setup ?? {}, kept = paperwork(setup), o = madeOrders(setup).find((x) => x.n === which);
  if (!o) return { say: "That purchase order isn't kept here any more." };
  if (o.back) return { say: `${o.po} was taken back already.` };
  return { setup: { ...setup, paperwork: { ...kept, orders: kept.orders.map((x) => (x === o ? { ...x, back: day } : x)) } },
    log: { what: "paperwork_taken_back", detail: { doc: "purchase_order", po: o.po, supplier: o.supplier, who: seat.role, day } }, said: `${o.po} is taken back. What was on it counts as not ordered.` };
}

/**
 * asked: { supplier: its key, lines: [{ key, qty }] }, no lines for nothing, or { supplier, clear: true } to be asked again. The
 * newest answer of a supplier takes the place of the one before, and lib/came.js holds it until their next bill.
 */
export function sayComing(inputs, asked, { ont, seat, day }) {
  if (!mayTake(seat.role, "make_purchase_orders")) return { say: "The owner or a manager says what is on its way." };
  const them = ont.get("supplier", tidy(asked?.supplier, 300)), setup = inputs.setup ?? {}, kept = paperwork(setup), lines_ = [];
  if (!them) return { say: "No supplier by that name any more." };
  if (!asked.clear) for (const l of Array.isArray(asked.lines) ? asked.lines.slice(0, MAX_ORDER_LINES) : []) {
    const x = ont.get("item", tidy(l?.key, 300)), words = tidy(l?.qty, 20), qty = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$|^\d*\.?\d+$/.test(words) ? Number(words.replace(/,/g, "")) : NaN;
    if (!words) continue;
    if (!x) return { say: "One of those items isn't on file any more. Open this page again." };
    if (!(qty >= 0) || qty > 1e7) return { say: `Type how many of ${x.item} are on their way, such as 48.`, at: { way: x._key } };
    if (qty > 0) lines_.push({ item: x.item, code: x.code ?? null, qty });
  }
  if (!asked.clear && !lines_.length && Array.isArray(asked.lines) && asked.lines.length) return { say: "Type how many are on their way, or press Nothing." };
  const was = comingSaid(setup).filter((c) => ont.same("supplier", c.supplier) !== them._key), coming = asked.clear ? was : [...was, { supplier: them.supplier, day, lines: lines_ }];
  return { setup: { ...setup, paperwork: { ...kept, coming } }, log: { what: "coming_said", detail: { supplier: them.supplier, lines: lines_.length, cleared: asked.clear === true, who: seat.role, day } },
    said: asked.clear ? "Taken out. You can answer it again." : lines_.length ? "Kept. It counts as on order today." : "Kept. Nothing counts as on its way from them today." };
}
/** What the owner says their count is in, where the sheet names no unit: { in: "singles", "cases" or "mixed", items: [{ key, in }] }. It is so of every count made by today. */
export function sayCount(inputs, asked, { ont, seat, day }) {
  if (!mayTake(seat.role, "make_purchase_orders")) return { say: "The owner or a manager says what the count is in." };
  const setup = inputs.setup ?? {}, kept = paperwork(setup), was = countSaid(setup);
  if (!["singles", "cases", "mixed"].includes(asked?.in)) return { say: "Say if it is in singles or in cases." };
  // each line the question was about is kept by itself, so a later question on the same count never changes what was said of these
  const items = [];
  for (const l of Array.isArray(asked.items) ? asked.items.slice(0, 2000) : []) {
    const x = ont.get("item", tidy(l?.key, 300)), is = asked.in === "mixed" ? l?.in : asked.in;
    if (x && ["singles", "cases"].includes(is)) items.push({ item: x.item, code: x.code ?? null, in: is });
  }
  if (asked.in === "mixed" && !items.length) return { say: "Say singles or cases beside at least one of them." };
  const counted = (inputs.sheet ?? []).reduce((m, s) => (s.counted > m ? s.counted : m), ""), same = Boolean(was) && was.day >= counted && items.length > 0, more = same ? was.items.filter((x) => !items.some((y) => y.item === x.item && y.code === x.code)) : [];
  return { setup: { ...setup, paperwork: { ...kept, count: { day, in: same ? was.in : asked.in, items: [...more, ...items] } } }, log: { what: "count_said", detail: { in: asked.in, items: items.length, who: seat.role, day } },
    said: asked.in === "mixed" ? "Kept. Each is counted the way you said." : `Kept. Your count is read in ${asked.in}.` };
}

export function orderPage(o, { business = "", from = "", costs = true } = {}) {
  const priced = costs && o.lines.some((l) => l.each != null), whole = priced && o.lines.every((l) => l.each != null);
  const col = (property, label, type = "text", unit = null) => ({ property, label, type, unit });
  const columns = [...(o.lines.some((l) => l.code) ? [col("code", "Code")] : []), col("what", "Item"), col("qty", "Quantity", "number"), ...(priced ? [col("each", "Each", "number", "$"), col("amount", "Amount", "number", "$")] : [])];
  return { document: "Purchase order", title: "Purchase order", reader: "supplier", number: o.po, business, from, ...(o.ai?.includes("supplier") ? { ai: [{ property: "supplier", label: "To", value: o.supplier, type: "text" }] } : {}), as_of: o.day, thing: null, notes: [], blocks: [
    { block: "facts", facts: [{ label: "To", value: o.supplier, type: "text" }, { label: "Date", value: o.day, type: "date" }] },
    o.ship ? { block: "said", label: "Ship to", words: o.ship } : { block: "blank", label: "Ship to", hint: "the delivery address", ruled: true },
    { block: "lines", columns, rows: o.lines.map((l) => columns.map((c) => (c.property === "amount" ? amount(l) : c.property === "what" && l.box ? `${l.what} (${boxesSaid(l.qty, l.box)})` : l[c.property] ?? null))) },
    ...(whole ? [{ block: "total", label: "Total", type: "number", unit: "$", value: Math.round(o.lines.reduce((t, l) => t + amount(l), 0) * 100) / 100 }] : []),
    ...(o.note ? [{ block: "said", label: "Note", words: o.note }] : []),
  ] };
}

// ── every other kind ──
export function makePages(inputs, asked, { ont, seat, day, may }) {
  const id = tidy(asked?.doc, 40), from = tidy(asked?.kind, 40);
  if (id === "purchase_order" || !Object.hasOwn(PAPERWORK, id) || !Object.hasOwn(ont.kinds, from) || !paperworkOf(from, ont).includes(id)) return { say: "That can't be made here." };
  const p = PAPERWORK[id], keys = [...new Set((Array.isArray(asked.keys) ? asked.keys : []).map((k) => tidy(k, 300)).filter(Boolean))];
  if (!may(id, from)) return { say: "Something on it is hidden for your role. The owner can change that in Settings, under Your people." };
  if (!keys.length) return { say: `Tick at least one to make a ${p.name}.` };
  if (keys.length > MAX_PAGES) return { say: `That is ${n(keys.length)}. Make up to ${MAX_PAGES} at a time.` };
  const { targets } = targetsOf(id, from, keys, ont, inputs.setup), found = new Set(targets.map((t) => t.key));
  if (keys.some((k) => !found.has(k))) return { say: "One of these changed since you opened this. Open it again to see them as they are now.", stale: true };
  const setup = inputs.setup ?? {}, kept = paperwork(setup), run = kept.n + 1, note = lines(asked.note, MAX_WORDS), top = topOf(kept, asked, seat);
  return { run, setup: { ...setup, paperwork: { ...kept, from: top, n: run, runs: [...kept.runs, { n: run, doc: id, kind: from, keys, day, ...(note ? { note } : {}) }].slice(-MAX_RUNS_KEPT), words: { ...kept.words, [id]: { note } } } },
    log: { what: "paperwork_made", detail: { doc: id, run, kind: from, keys: keys.slice(0, 200), who: seat.role, day, ...(top !== (kept.from ?? "") ? { address: top } : {}) } }, said: `Made: ${count(keys.length, p.name)}.` };
}

/** What was made under one number: { orders } or { run }, or null. */
export function madeUnder(setup, run) {
  const orders = madeOrders(setup).filter((o) => o.run === run && !o.back);
  return orders.length ? { orders } : { run: paperwork(setup).runs.find((r) => r.n === run) ?? null };
}
/** The words typed on the last ones made, offered again. */
export const lastWords = (setup, id) => ({ ship: "", note: "", ...(paperwork(setup).words?.[id] ?? {}) });
