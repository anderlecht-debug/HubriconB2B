/**
 * Paperwork for a whole list, in the owner app (lib/paperwork.js; docs/build/DOCUMENTS.md, "For a whole list"): the one
 * screen where the rows are looked over, ticked and changed, and the pages made from them, printed together.
 *
 *   paperParams(sp)                   { batch, made } of an address: batch=purchase_order beside tool=.. (a built list, with
 *                                     its filters) or thing=.. (a kind of thing, or one supplier with key=..); made=7: the
 *                                     pages made then, to print again
 *   paperLinks(ont, kind, at)         a button for each kind of paperwork this kind of thing can be made into, for a person
 *                                     who may; at: the address it is made from ({ thing } or { tool, filter })
 *   paperScreen(inputs, params, ctx)  the screen's HTML. ctx: { ont, whole, seat, business, day, mayPrint, listed }; listed():
 *                                     the rows of the list named in the address, as { kind, keys, name }, or null
 *   listRows(list, ont, filter)       those rows: of a list that is a tool on the map, or of any other list whose names open pages
 *   paperworkAnswer(inputs, asked, ctx)   what the screen sends: { do: "make", doc, .. } or { do: "back", n }
 *                                     -> { setup, log, said, go? } for the caller to keep, or { say, at?, stale? }
 *
 *   buyingFor(inputs, seat)           this week's orders as Today's card shows them (lib/buying_card.js), or null for a
 *                                     person who may not make them
 *
 * Nothing here sends anything. Pure: no clock, no storage, no network.
 */
import { OFF_PAPERS } from "./off_screen.js";
import { mapFor, businessHref, businessParams, sheetAnswer } from "./owner_business.js";
import { fillParts } from "./bulk_edit.js";
import { dayShort } from "./rule_book.js";
import { documentsScreen, daySaid, messageOf } from "./document_page.js";
import { fillDocument } from "./document.js";
import { buyingOf, checkFor, OLD_DAYS, supplierSaid, workedFor } from "./buying.js";
import { madeOrders } from "./made_orders.js";
import { blind } from "./access.js";
import { mayTake, ontologyOf } from "./ontology.js";
import { AMOUNTS, ordersName } from "./order_amounts.js";
import { stockOf } from "./stock.js";
import { boxesOf } from "./units.js";
import { runTool } from "./tool.js";
import { dayNo } from "./firstrun.js";
import { MAX_ORDER_LINES, MAX_PAGES, PAPERWORK, count, documentFor, lastWords, letterheadOf, mayWriteTop, madeUnder, makeOrders, makePages, nextNumbers, orderPage, orderRows, ordersRead, paperworkOf, sayComing, sayCount, takeBack, targetsOf } from "./paperwork.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => (x == null ? "" : Number(x).toLocaleString("en-US"));
const listed = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
/** Rows looked over on one screen, and rows of a list read for it. */
export const SHOWN = 200;
const READ = 2000, BEFORE = 20;

export function paperParams(sp) {
  const batch = sp.get("batch"), made = Number(sp.get("made")), one = Number(sp.get("one"));
  return { ...(batch && Object.hasOwn(PAPERWORK, batch) ? { batch } : {}), ...(Number.isInteger(made) && made > 0 ? { made, ...(Number.isInteger(one) && one > 0 ? { one } : {}) } : {}) };
}

/** May this person make it? A purchase order changes what counts as on its way; the rest only print what they may see. */
const GONE = "That page isn't made here any more.";
const mayMake = (id, kind, ont, mayPrint) => !OFF_PAPERS.has(id) && (id === "purchase_order" ? mayTake(ont.seat.role, "make_purchase_orders") : !ont.hides?.(kind) && mayPrint(ont, documentFor(id, kind, ont)));
const at = ({ tool = null, filter = {}, thing = null, key = null }) => (tool ? { tool, ...Object.fromEntries(Object.entries(filter).map(([k, v]) => [`f.${k}`, v])) } : { thing, key });

// a purchase order is not offered: working out what to buy is not what we build (COMPANY.md, "Not the offer"). One already made still opens
export function paperLinks(ont, kind, from, mayPrint) {
  return kind && Object.hasOwn(ont.kinds, kind) ? paperworkOf(kind, ont).filter((id) => id !== "purchase_order" && mayMake(id, kind, ont, mayPrint))
    .map((id) => `<a class="ws-btn" href="${esc(businessHref({ ...at(from), batch: id }))}">${esc(PAPERWORK[id].ask)}</a>`).join("") : "";
}

export function listRows({ tool = null, rows = [] }, ont, filter = {}) {
  if (tool) {
    if (!tool.blocks.some((b) => b.block === "table")) return null;
    const has = new Set(tool.filters ?? []), on = Object.fromEntries(Object.entries(filter).filter(([k]) => has.has(k)));
    const r = runTool({ ...tool, blocks: tool.blocks.filter((b) => ["calculation", "table"].includes(b.block)).map((b) => (b.block === "table" ? { ...b, limit: READ } : b)) }, ont, { filter: on });
    return { kind: r.of, keys: r.blocks.find((b) => b.block === "table").rows.map((x) => x.key) };
  }
  const named = rows.map((r) => (r.page ? businessParams(r.page) : null)).filter((p) => p?.key), kind = named[0]?.thing;
  return kind ? { kind, keys: named.filter((p) => p.thing === kind).map((p) => p.key) } : null;
}

const plain = (title, words, back) => `<p class="om-back"><a href="${esc(back)}">← Back</a></p><h1 class="ow-greeting">${esc(title)}</h1><p class="ow-line">${esc(words)}</p>`;
const box = (name, label, said) => `<label class="ob-in"><span class="ob-in-l">${esc(label)} <i>(optional)</i></span><textarea class="yr-say-t" name="${name}" rows="3" maxlength="300">${esc(said)}</textarea></label>`;
/** What is on file, for someone who may change it; null for anyone else, who gets no box. */
const topFor = (inputs, seat) => (mayWriteTop(seat.role) ? letterheadOf(inputs.setup) : null);
const words = (id, last, top, extra = "") => `<div class="mk-words">${top == null ? "" : box("from", "Your address and phone, under your name", top)}${extra}<label class="ob-in"><span class="ob-in-l">${esc(PAPERWORK[id].note ?? "A note on every one")} <i>(optional)</i></span><textarea class="yr-say-t" name="note" rows="3" maxlength="500">${esc(last.note)}</textarea></label></div>`;
const bar = (label) => `<div class="bs-save mk-bar"><button type="submit" class="ws-btn ws-btn-1" data-pw-make>${esc(label)}</button><b data-pw-total></b><p class="ow-note" role="status" aria-live="polite" data-pw-said></p><p class="ow-note mk-none">Hubris sends nothing. You print the pages and send them.</p></div>`;
const tick = (name, on) => `<td class="bs-tick"><input type="checkbox" data-pw-tick aria-label="${esc(name)}"${on ? " checked" : ""}></td>`;
const tickAll = '<th scope="col" class="bs-tick"><label><input type="checkbox" data-pw-all aria-label="Tick all"><span class="mk-all">All of them</span></label></th>';

// ── purchase orders ──
const WEEK = { thing: "stock", batch: "purchase_order" }, SHOWN_SUPPLIERS = 6;
/** Days the sales may lag before the screen says the ones since are estimated. */
const LAG = 4;
/** What the orders were worked out from, and what they leave out, each in one sentence. */
const fromSaid = (b) => `From your sales to ${dayShort(b.asOf)}, your count of ${dayShort(b.counted)}${b.suppliers.every((g) => g.on_way === "ask") ? "" : ", what is on order"} and how long each supplier takes.${b.daysOld >= LAG ? ` What sold since ${dayShort(b.asOf)} is estimated.` : ""}`;
const oldSaid = (b) => (b.daysOld > OLD_DAYS ? `Your newest sales are ${b.daysOld} days old, too old to ${b.bare ? `say what is running low. Send your sales since ${dayShort(b.asOf)}.` : `order from. Send your sales since ${dayShort(b.asOf)}, and Hubris works out how many of each.`}` : "");
/** What no file can say of a supplier nobody sends orders for. With amounts given it is asked instead, at their order. */
const unkeptSaid = (b) => (b.bare && b.unkept?.length ? `You send no purchase orders for ${b.unkept.length > 3 ? count(b.unkept.length, "supplier") : listed(b.unkept.map(supplierSaid))}, so goods that came and aren't billed yet aren't counted${!b.unsaid?.length ? "" : `, nor is anything on its way${b.unsaid.length < b.unkept.length ? ` from ${b.unsaid.length > 3 ? count(b.unsaid.length, "supplier") : listed(b.unsaid.map(supplierSaid))}` : ""}`}.${b.untold?.length ? ` Goods on the shelf when you counted${b.untold.length < b.unkept.length ? ` from ${b.untold.length > 3 ? count(b.untold.length, "supplier") : listed(b.untold.map(supplierSaid))}` : ""} but billed after it are counted twice.` : ""}` : "");
/** Sales lines whose quantity is not in the file, worked out from what the line comes to. */
const workedSaid = (b) => (b.worked ? `${count(b.worked, "line")} in your files ${b.worked === 1 ? "gives" : "give"} no quantity. ${b.worked === 1 ? "It is" : "They are"} worked out from what the line comes to and the item's price that day.` : "");
/** How long an order has to last where no file says how often they are ordered from: once above the orders, for all of theirs. */
const guessedSaid = (b) => { const xs = b.guessed ?? [], one = xs.length === 1, days = new Set(xs.map((x) => x.days)); return !xs.length ? "" : `These orders are worked out to last until your next one to ${listed([...xs.slice(0, 4).map((x) => `${supplierSaid(x.supplier)}${days.size > 1 ? ` (${count(x.days, "day")})` : ""}`), ...(xs.length > 4 ? [`${n(xs.length - 4)} more`] : [])])}${days.size > 1 ? "" : `, taken to be in ${count(xs[0].days, "day")}`}. That is a guess: ${one ? "no order to them is on file, and too few of their bills" : "no order to any of them is on file, and too few of their bills"} to say how often you order. Order more if it will be longer.`; };
/** Some of a list, and how many more there are. */
const some = (xs, say, most = 3) => [...xs.slice(0, most).map(say), ...(xs.length > most ? [`And ${n(xs.length - most)} more.`] : [])];
/** An item not ordered that is out before anything can bring more, by name. */
const outOf = (x) => `${x.item}: ${x.left ? `out around ${dayShort(x.on)}` : "none left"}${x.unless ? `, unless ${x.unless.po ?? "the order"}, billed ${dayShort(x.unless.day)}, is here already` : x.due ? `, and what is on its way ${x.due <= x.today ? `was due ${dayShort(x.due)}` : `is due around ${dayShort(x.due)}`}` : ", and an order made next week would come after that"}.${x.check ? ` ${x.check.says} ${x.check.look}` : ""}`;
const watchOf = (x) => `${x.item} is not ordered, but check it. ${x.says}`;
/** The season the numbers leave out, in one line: a file too short to show one, or the items last year's same weeks say it of. */
const seasonSaid = ({ from, items, ahead = [] }) => {
  if (from) return `Your sales start on ${dayShort(from)}, too short a time to show last year's same weeks, so a busy or slow season ahead isn't in these numbers.`;
  const some = (more) => { const xs = items.filter((x) => x.more === more); return xs.length ? `${listed([...xs.slice(0, 3).map((x) => x.item), ...(xs.length > 3 ? [`${n(xs.length - 3)} more`] : [])])} sold ${more ? "a lot more" : "a lot less"}` : ""; };
  // named and quiet: the numbers go by what sells now, and last year says more is coming
  const k = ahead.length, next = !k ? "" : `Last year ${listed([...ahead.slice(0, 3).map((x) => x.item), ...(k > 3 ? [`${n(k - 3)} more`] : [])])} sold ${k === 1 ? `about ${n(Math.round(ahead[0].times))} times what it sells` : "at least 3 times what they sell"} now in ${ahead.every((x) => x.soon) ? "the weeks ahead" : "the weeks soon after this order"}. That isn't in these numbers.`;
  return [items.length ? `In the weeks these orders have to last, last year ${[some(true), some(false)].filter(Boolean).join(", and ")} than just before. That isn't in these numbers.` : "", next].filter(Boolean).join(" ");
};
/** Items on these orders that no bill and no order names: said of all of them once, above them. */
const unnamedSaid = (b) => { const xs = b.suppliers.flatMap((g) => g.rows.flatMap((r) => (r.unnamed ? [r.item] : []))); return xs.length ? `No bill or purchase order names ${listed([...xs.slice(0, 3), ...(xs.length > 3 ? [`${n(xs.length - 3)} more`] : [])])}, so anything that came of ${xs.length === 1 ? "it" : "them"} since your count isn't counted.` : ""; };
const unmatchedOf = (x) => `${x.po ? `${x.po} from` : "An order from"} ${supplierSaid(x.supplier)} has ${x.qty > 0 ? `${n(x.qty)} of ` : ""}${x.what ? `"${x.what}", which matches nothing you sell or count` : "a line that names no item"}, so it is not counted.`;
const LINE = { rows: "An invoice", bills: "A bill", pos: "A purchase order", sheet: "A stock count" };
const aheadOf = (x) => `${LINE[x.file]}${x.file === "bills" || x.file === "pos" ? ` from ${supplierSaid(x.supplier)}` : x.file === "rows" ? ` to ${x.supplier}` : ` of ${x.what}`}${x.what && x.file !== "sheet" ? ` for ${x.what}` : ""} is dated ${daySaid(x.when)}${x.line == null ? "" : `, line ${n(x.line)} of its file`}. That day is still to come, so it is not counted${x.file === "pos" ? ", and how long they take is worked out without it" : ""}.`;
/** Several lines dated on days still to come, each named and what that means said once. */
const aheadSaid = (xs, most) => {
  if (xs.length < 2) return xs.map(aheadOf).join("");
  const one = (x) => aheadOf(x).replace(/\. That day .*$/, "").replace(/ is dated /, ", ").replace(/^A/, "a"), pos = xs.some((x) => x.file === "pos");
  return `${n(xs.length)} lines are dated on days still to come, so they are not counted${pos ? ", and how long those suppliers take is worked out without them" : ""}: ${[...xs.slice(0, most).map(one), ...(xs.length > most ? [`and ${n(xs.length - most)} more`] : [])].join("; ")}.`;
};
const askOf = (x) => (AMOUNTS.on ? `${x.item} has no number yet. ${x.says}` : `${x.item} may be running low. ${x.says}`);
/** What has to be said before there is a number, once for the widest thing each covers: a supplier, the count, an item's box. */
const needsSaid = (b) => {
  const of = (id) => b.ask.filter((x) => x.id === id), ways = [...new Set(of("way").map((x) => x.supplier))].sort(), boxes = of("unit"), three = (xs, one) => (xs.length > 3 ? count(xs.length, one) : listed(xs));
  return [ways.length ? `what is on its way from ${three(ways.map(supplierSaid), "supplier")}` : "", of("shelf_unit").length ? "if your count is in singles or in cases" : "", boxes.length ? `how many are in one box of ${three(boxes.map((x) => x.item), "item")}` : ""].filter(Boolean);
};
const needed = (b) => { const xs = needsSaid(b); return xs.length ? `Say ${listed(xs)}.` : ""; };
/** What is asked once for many is said once; anything else missing is said by item. */
const ASKED = new Set(["unit", "shelf_unit", "way"]);
const leftSaid = (b) => [...some(AMOUNTS.on ? b.ask.filter((x) => !ASKED.has(x.id)) : b.ask, askOf), ...some(b.out, outOf), ...some(b.adrift ?? [], (x) => x.says), ...some(b.watch, watchOf, 2), b.noLead.length ? `${count(b.noLead.reduce((t, x) => t + x.items, 0), "counted item")} left off: nobody has said how many days ${b.noLead.length === 1 ? supplierSaid(b.noLead[0].supplier) : `${count(b.noLead.length, "supplier")}`} take${b.noLead.length === 1 ? "s" : ""}.` : "",
  b.none.length ? `${count(b.none.length, "item")} left off, with no supplier on file.` : "", b.unread.length ? `${count(b.unread.length, "counted item")} left off: your sales give no quantity for ${b.unread.length === 1 ? "it" : "them"}.` : "",
  b.uncounted.length ? `${count(b.uncounted.length, "item")} you sell ${b.uncounted.length === 1 ? "has" : "have"} no count.` : "", lateSaid(b), ...some(b.unmatched, unmatchedOf, 2), aheadSaid(b.ahead, 1), workedSaid(b), unnamedSaid(b), guessedSaid(b), unkeptSaid(b)].filter(Boolean).join(" ");
/** Items left off because an order that is overdue still counts: the gap on Today says to ask after it, and this what rests on it. */
const itemsLate = (b) => new Set(b.late.map((x) => x.key)).size;
const lateSaid = (b) => { const k = itemsLate(b); return k ? `${count(k, "item")} ${k === 1 ? "is" : "are"} left off because an order that is overdue still counts.` : ""; };
/** With nothing to order: that everything lasts only where it is so of every item. */
const noneSaid = (b) => (b.bare && !b.lasts ? (b.ask.length || b.noLead.length || b.none.length || b.unread.length ? "Hubris can't tell yet if everything you counted will last." : `Nothing${b.late.length || b.watch.length || b.adrift?.length ? " else" : ""} is running low.`) : b.lasts ? `Nothing to order this week. Everything you counted lasts until next week's order would arrive${b.relies ? ", with what is on its way" : ""}.`
  : b.ask.length || b.noLead.length || b.none.length || b.unread.length ? "Hubris can't work out all of this week's orders yet." : b.late.length || b.watch.length || b.adrift?.length ? "Nothing else to order this week." : b.season.items.length ? "Nothing to order this week, going by what sells now." : "Nothing to order this week.");
/**
 * What the card says of its numbers when none has to be checked: that nothing puts one in doubt only where that is so of
 * every one, else how many could be a little off, else nothing (what is left out is said below it).
 */
const surely = (b) => (b.state !== "orders" || b.odd || !b.lines ? "" : b.about ? `None has to be checked. What could move ${b.about === 1 ? "one" : n(b.about)} of them a little is under How it was worked out.` : b.season.items.length || b.season.ahead.length || b.other || unnamedSaid(b) || b.unkept.length || b.guessed?.length || b.ahead.length || b.unmatched.length || b.daysOld >= LAG || b.lagging?.length ? "" : b.slight ? "None has to be checked. What your files leave open would change none of them by a quarter, or by a whole case." : "Nothing in your files puts a number in doubt.");

export function buyingFor(all, seat) {
  const inputs = blind(all, seat);
  if (!mayTake(seat.role, "make_purchase_orders") || !(inputs?.rows?.length)) return null;
  const whole = ontologyOf(inputs), b = buyingOf(inputs, { ont: mapFor(whole, seat), whole, today: whole.day });
  if (!b) return null;
  const made = b.made && { many: b.made.many, said: `${b.state === "none" ? "This week's" : "Already made this week:"} ${count(b.made.many, "order")}${b.state === "none" ? ` ${b.made.many === 1 ? "was" : "were"} made` : ","} ${dayShort(b.made.day)}.`, href: businessHref({ batch: "purchase_order", made: b.made.run }) };
  return { state: b.state, ...(b.bare ? { bare: true } : {}), href: businessHref(WEEK), lines: b.lines, odd: b.odd, sure: surely(b), short: b.short, ask: b.ask.length, ...(b.waiting ? { waiting: b.waiting } : {}), ...(AMOUNTS.on && needed(b) ? { needs: needed(b) } : {}), suppliers: b.suppliers.slice(0, SHOWN_SUPPLIERS).map((g) => ({ name: supplierSaid(g.supplier), items: g.rows.length, odd: g.odd, ...(g.waiting ? { waits: g.waiting } : {}), arrives: g.arrives ? dayShort(g.arrives) : "" })), more: Math.max(0, b.suppliers.length - SHOWN_SUPPLIERS),
    ...(b.state === "count" ? { sheet: b.sheet, left: aheadSaid(b.ahead, 1) } : { from: fromSaid(b), old: oldSaid(b), left: leftSaid(b), season: b.state === "old" ? "" : seasonSaid(b.season) }), made, asOf: dayShort(b.asOf),
    // once this week's orders are made there is nothing more to say, unless something will not last
    ...(b.state === "none" && !(made && b.lasts) ? { said: noneSaid(b) } : {}) };
}

/** The rows of any other list as they stand now. An item left off because an overdue order still counts is filled in without it. */
function listNow(inputs, ont, whole, from) {
  // the same check on each number as this week's orders carry
  const s = stockOf(ont.read ?? inputs, { asOf: whole.asOf, now: whole.day }), stale = dayNo(s.now) - dayNo(s.asOf) > OLD_DAYS;
  // with no amounts given there is none to check
  const by = new Map((AMOUNTS.on ? s.products : []).flatMap((p) => ((p.check || p.about) && p.low ? [[p.code, p]] : []))), got = orderRows(inputs, ont, from ?? {});
  // sales too old to order from: what is on hand and how long it lasts are as old, so neither is shown as today's
  const r = { ...got, stale, suppliers: got.suppliers.map((g) => ({ ...g, rows: g.rows.map((row) => { const x = stale ? { ...row, on_hand: null, days_left: null } : row, c = by.get(x.code ?? x.item); return !c ? x : c.check ? { ...x, check: { ...checkFor(c.check, ont.seat.costs && ont.seat.prices), blank: Boolean(c.check.blank) } } : { ...x, working: [(({ says, look }) => `${says} ${look}`)(checkFor(c.about, ont.seat.costs && ont.seat.prices))] }; }) })) };
  if (!r.suppliers.some((g) => g.rows.some((x) => x.order_qty == null && x.on_order > 0))) return r;
  const late = new Map((buyingOf(inputs, { ont, whole, today: whole.day })?.late ?? []).map((x) => [x.key, x]));
  return { ...r, suppliers: r.suppliers.map((g) => ({ ...g, rows: g.rows.map((x) => { const o = x.order_qty == null ? late.get(x.key) : null; return o?.again > 0 ? { ...x, order_qty: o.again, again: o } : x; }) })) };
}
/** How many of each the screen would say now: what was pressed is made only where it is still that. */
const workedNow = (inputs, ont, whole) => (mode, keys) => (mode === "week" ? workedFor(buyingOf(inputs, { ont, whole, today: whole.day })) : workedFor(listNow(inputs, ont, whole, { kind: "item", keys })));

/** What the owner said is on its way from one supplier today, and a way to say it again. An answer a day old is asked again: what was ordered since is on no file. */
const waySaid = (who, way, then = false, partly = false) => (partly ? "besides your purchase orders, " : "") + (way.lines.length ? `${listed(way.lines.map((l) => `${n(l.qty)} of ${l.item}`))} from ${who} ${way.lines.length === 1 && way.lines[0].qty === 1 ? `${then ? "was" : "is"} on its` : `${then ? "were" : "are"} on their`} way, or here and not billed yet` : `nothing from ${who} ${then ? "was" : "is"} on its way, or here and not billed yet`);
const wayKept = (key, who, way, partly) => `<div class="mk-way"><p>${esc(`You said today that ${waySaid(who, way, false, partly)}. These orders go by that.`)}</p><button type="button" class="ws-btn" data-way-clear="${esc(key)}">Ask me again</button></div>`;
/** No order to them is on any file: what is on its way is asked once, at their order. */
function wayAsk(g) {
  const who = supplierSaid(g.supplier), was = new Map((g.was?.lines ?? []).map((l) => [l.item, l.qty])), some = was.size > 0, waits = g.waiting;
  return `<div class="mk-way" data-way="${esc(g.key)}"><p><b>${esc(g.partly ? `Besides what is on your purchase orders, is anything from ${who} on its way, or here since your count and not billed yet?` : `Is anything from ${who} already on its way, or here since your count and not billed yet?`)}</b>${esc(g.was ? ` On ${dayShort(g.was.day)} you said ${waySaid(who, g.was, true, g.partly)}.` : ` ${g.partly ? "Some of their bills are for no order on your files." : "No file of yours says."} ${waits === 1 ? "One item has" : `${n(waits)} items have`} no number until you do.`)}</p><button type="button" class="ws-btn" data-way-none>Nothing</button><details${some ? " open" : ""}><summary class="ws-btn">Yes, some is</summary><ul>${[...g.rows, ...[...was].filter(([x]) => !g.rows.some((r) => r.item === x)).map(([x]) => ({ item: x, key: x }))].map((r) => `<li><label>${esc(r.item)}${r.box ? ` <span class="mk-code">${esc(`${n(r.box.n)} to a ${r.box.word}, count single ones`)}</span>` : ""}<input class="mk-in" data-way-item="${esc(r.key)}" inputmode="decimal" maxlength="12" autocomplete="off" value="${esc(was.get(r.item) ?? "")}" aria-label="${esc(`How many ${r.item} are on their way, or here and not billed yet`)}"></label></li>`).join("")}</ul><button type="button" class="ws-btn ws-btn-1" data-way-save>Save what is coming</button></details><p class="ow-note" role="status" aria-live="polite" data-way-said></p></div>`;
}
/** How late they bill: asked in their own block once what is on its way is known, and only where the answer would change a number. */
function lagAsk(key, who) {
  return `<div class="mk-way" data-lag="${esc(key)}"><p><b>${esc(`How many days after the goods does ${who}'s bill come?`)}</b> ${esc(`Goods on the shelf when you counted and billed after it are counted twice until you say. Type 0 if the bill comes with them. You are asked once.`)}</p><input class="mk-in" data-lag-days inputmode="numeric" maxlength="4" autocomplete="off" aria-label="${esc(`Days after the goods ${who}'s bill comes`)}"><button type="button" class="ws-btn" data-lag-save>Save</button><p class="ow-note" role="status" aria-live="polite" data-way-said></p></div>`;
}
/** What more than one of what it comes in are called: cases, boxes, bags. */
const boxWord = (word) => boxesOf(2, word).replace(/^2 /, "");
/** Where the count names no unit and holds what is bought by the box: asked once for the whole sheet, over a few of its own lines read both ways. */
function countAsk(b) {
  const xs = b.ask.filter((x) => x.id === "shelf_unit" && x.count).sort((x, y) => Number(Boolean(y.count.sold)) - Number(Boolean(x.count.sold))), said = b.count_said ?? null;
  if (!xs.length) return "";
  // sold by the case, it is the singles that make another number of it
  const cased = (x) => (x.count.n ? `${n(Math.round((x.count.qty / x.count.n) * 10) / 10)} ${boxWord(x.count.word)} of ${n(x.count.n)}` : `fewer ${boxWord(x.count.word)} than that`);
  const both = (x) => x.count.sold ? `${n(x.count.qty)} counted, and you sell it by the ${x.count.word}. In ${boxWord(x.count.word)} that is ${n(x.count.qty)}. In singles it is ${cased(x)}.` : `${n(x.count.qty)} counted. In singles that is ${n(x.count.qty)}. In ${boxWord(x.count.word)} of ${n(x.count.n)} it is ${n(x.count.qty * x.count.n)}.`;
  const one = (x, i) => `<li><span>${esc(x.item)} <span class="mk-code">${esc(`${n(x.count.qty)} counted`)}</span></span><span class="mk-each" role="group" aria-label="${esc(x.item)}"><label><input type="radio" name="count-${i}" value="singles" data-count-item="${esc(x.key)}"> ${esc(n(x.count.qty))} singles</label><label><input type="radio" name="count-${i}" value="cases" data-count-item="${esc(x.key)}"> ${esc(x.count.sold ? `${n(x.count.qty)} ${boxWord(x.count.word)}` : `${n(x.count.qty)} ${boxWord(x.count.word)}, ${n(x.count.qty * x.count.n)}`)}</label></span></li>`;
  return `<section class="ws-card mk-count" data-count><header class="ws-card-h"><h2 class="ws-label">Is this count in singles or in cases?</h2></header><div class="mk-way"><p>${esc(`Your count of ${dayShort(b.counted)} doesn't say, and ${xs.length === 1 ? "one item on it is" : `${n(xs.length)} items on it are`} bought or sold by the box. ${said ? `On ${dayShort(said.day)} you said ${said.in === "mixed" ? "it was mixed" : `yours was in ${said.in}`}. ` : ""}You are asked once for each count.`)}</p><ul class="mk-both">${xs.slice(0, 3).map((x) => `<li><b>${esc(x.item)}</b> ${esc(both(x))}</li>`).join("")}</ul>`
    + `<button type="button" class="ws-btn" data-count-in="singles">In singles</button><button type="button" class="ws-btn" data-count-in="cases">In cases</button><details><summary class="ws-btn">It's mixed</summary><ul>${xs.map(one).join("")}</ul><button type="button" class="ws-btn ws-btn-1" data-count-in="mixed">Save these</button></details><p class="ow-note" role="status" aria-live="polite" data-way-said></p></div></section>`;
}
/** Where the one thing a line waits for is said. */
const SAY_AT = { way: "Say it above.", shelf_unit: "Say which at the top.", unit: "Say it at the top." };
function orderCard(g, po, costs, bare, kept = () => false, { boxes = false, lag = false } = {}) {
  const rows = g.rows.map((r) => {
    const check = r.check ?? null, missing = r.missing ?? null, why = [r.had == null ? "" : `${n(r.had.qty)} on hand on ${dayShort(r.had.day)}.`, ...(r.facts ?? []).map((x) => x.says), r.box && !(r.facts ?? []).some((x) => x.id === "box") ? `Ordered by the ${r.box.word} of ${n(r.box.n)}.` : "", r.prints !== r.item ? `Prints as "${r.prints}", as they bill it.` : "", ...r.waits.map((w) => `${n(w.qty)} already ordered on ${w.po}, ${daySaid(w.day)}.`), ...(r.given ?? []).map((o) => `${n(o.qty)} coming ${dayShort(o.day)}${o.po ? ` on ${o.po}` : ""}.`), ...(r.late ?? []).map((o) => `${n(o.qty)} ordered ${dayShort(o.day)}${o.po ? ` on ${o.po}` : ""} ${o.qty === 1 ? "is overdue, and still counts" : "are overdue, and still count"} as on order.`), r.again ? `${n(r.again.qty)} ordered ${dayShort(r.again.day)}${r.again.po ? ` on ${r.again.po}` : ""} ${r.again.qty === 1 ? "is" : "are"} overdue. This is how many to order if ${r.again.qty === 1 ? "it isn't" : "they aren't"} coming.` : ""].filter(Boolean).join(" ");
    return `<tr data-pw-row="${esc(r.key)}"${check ? " data-odd" : ""}${missing ? " data-wait" : ""} data-on-order="${esc(r.on_order ?? "")}" data-worked="${esc(r.order_qty ?? "")}">${tick(`Order ${r.item}`, r.order_qty > 0)}<th scope="row">${esc(r.item)}${r.code && r.code !== r.item ? ` <span class="mk-code">${esc(r.code)}</span>` : ""}${check ? `<p class="qt-why by-why"><i class="ws-state">${check.blank ? "No number yet" : "Check the number"}</i> ${esc(`${check.says} ${check.look}`)}${check.id !== "boxes" && !check.box ? "" : kept(r.key, true) ? ` <a href="${esc(businessHref({ thing: "item", key: r.key }))}">Say how many are in one</a>` : check.box ? " The owner can say how many are in one box." : ""}</p>` : missing ? `<p class="qt-why by-wait"><i class="ws-state is-wait">No number yet</i> ${esc(`${missing.says} ${missing.id === "unit" && !boxes ? missing.look : SAY_AT[missing.id] ?? missing.look}`)}</p>` : ""}${why ? `<p class="qt-why">${esc(why)}${kept(r.key) ? ` <a href="${esc(businessHref({ thing: "item", key: r.key }))}">Change how many are in one</a>` : ""}</p>` : ""}${r.working?.length ? `<details class="by-how"><summary>How it was worked out</summary><p>${esc(r.working.join(" "))}</p></details>` : ""}</th>`
      + (bare ? (r.since == null ? "" : `<td class="ws-num" data-l="Sold since">${n(r.since)}</td><td class="ws-num" data-l="Last bought">${n(r.last_qty)} on ${esc(dayShort(r.last))}</td>`) : `<td class="ws-num" data-l="On hand">${r.on_hand == null && missing ? "Not known" : n(r.on_hand)}</td><td class="ws-num" data-l="On order">${r.on_order == null && (r.on_hand != null || missing) ? "Not known" : n(r.on_order)}</td><td class="ws-num" data-l="Days left">${n(r.days_left)}</td>`)
      + `<td class="mk-box" data-l="How many to order"><input class="mk-in" name="qty" inputmode="decimal" maxlength="12" aria-label="How many ${esc(r.item)}" value="${esc(r.order_qty ?? "")}"></td>`
      + (costs ? `<td class="mk-box" data-l="Price each"><input class="mk-in" name="each" inputmode="decimal" maxlength="14" aria-label="Price each, ${esc(r.item)}" value="${esc(r.each == null ? "" : r.each < 1 || Math.abs(r.each * 100 - Math.round(r.each * 100)) > 1e-6 ? String(r.each) : r.each.toFixed(2))}"></td>` : "") + "</tr>";
  }).join("");
  return `<section class="ws-card mk-card" data-pw-order="${esc(g.key)}"><header class="ws-card-h"><h2 class="ws-label">${esc(supplierSaid(g.supplier))}</h2><label class="mk-po">Order number <input class="mk-in" name="po" maxlength="30" value="${esc(po)}" aria-label="Order number for ${esc(supplierSaid(g.supplier))}"></label></header>${g.on_way === "ask" ? wayAsk(g) : g.on_way ? wayKept(g.key, supplierSaid(g.supplier), g.on_way, g.partly) : ""}${lag && g.on_way !== "ask" ? lagAsk(g.key, supplierSaid(g.supplier)) : ""}`
    + `<div class="ws-scroll"><table class="ws-table mk-table"><thead><tr>${tickAll}<th scope="col">Item</th>${bare ? (g.rows[0].since == null ? "" : '<th scope="col" class="ws-num">Sold since</th><th scope="col" class="ws-num">Last bought</th>') : '<th scope="col" class="ws-num">On hand</th><th scope="col" class="ws-num">On order</th><th scope="col" class="ws-num">Days left</th>'}<th scope="col">How many to order</th>${costs ? '<th scope="col">Price each</th>' : ""}</tr></thead><tbody>${rows}</tbody></table></div><p class="mk-sum" data-pw-sum></p>`
    + (g.rows.length > MAX_ORDER_LINES ? `<p class="ow-note">One order holds up to ${MAX_ORDER_LINES} lines.</p>` : "") + "</section>";
}

/** What was made before, newest first: what became of each as the files since tell it, and a way to take one back. */
function madeBefore(inputs) {
  const all = madeOrders(inputs.setup);
  if (!all.length) return "";
  const lines = new Map();
  for (const p of ordersRead(inputs).pos ?? []) if (p.made) (lines.get(p.made) ?? lines.set(p.made, []).get(p.made)).push(p);
  const now = (o) => {
    if (o.back) return `Taken back ${daySaid(o.back)}.`;
    const xs = lines.get(o.n);
    if (!xs) return "In your own purchase orders now.";
    const still = xs.filter((p) => !p.received);
    if (!still.length) return `Arrived, by your bills to ${daySaid(xs.map((p) => p.received).sort().at(-1))}.`;
    return still.some((p) => p.lapsed) ? "Never seen on a bill, so it no longer counts as on its way." : still.length < xs.length ? "Part of it has been billed. The rest counts as on order." : "Not billed yet. It counts as on order.";
  };
  // each opens alone, so one supplier is never handed another's prices; the ones made together also open together
  const together = new Map();
  for (const o of all) if (!o.back) together.set(o.run, (together.get(o.run) ?? 0) + 1);
  const set = (o) => { const k = together.get(o.run); together.delete(o.run); return k > 1 ? `<a class="ws-btn" href="${esc(businessHref({ batch: "purchase_order", made: o.run }))}">Open all ${k} made together</a>` : ""; };
  const rows = [...all].reverse().slice(0, BEFORE).map((o) => `<li class="mk-was"><p><b>${esc(o.po)}</b> to ${esc(o.supplier)}, ${esc(daySaid(o.day))}, ${count(o.lines.length, "line")}. ${esc(now(o))}</p>`
    + (o.back ? "" : `<div class="ws-actions"><a class="ws-btn" href="${esc(businessHref({ batch: "purchase_order", made: o.run, one: o.n }))}">Open to print</a>${set(o)}${lines.get(o.n)?.some((p) => !p.received) ? `<button type="button" class="ws-btn" data-pw-back="${o.n}">It was never sent</button>` : ""}</div>`) + "</li>").join("");
  return `<section class="ws-card mk-before"><header class="ws-card-h"><h2 class="ws-label">Made before <span class="om-count">${n(all.length)}</span></h2></header><ul>${rows}</ul>${all.length > BEFORE ? `<p class="ow-note">The last ${BEFORE} of ${n(all.length)}.</p>` : ""}</section>`;
}

/** The week's orders, or some suppliers' part of them. */
function weekFor(b, only, ont) {
  if (!b || !only) return b;
  const suppliers = b.suppliers.filter((g) => only.has(g.key)), sum = (f) => suppliers.reduce((t, g) => t + f(g), 0);
  const theirs = (x) => only.has(ont.get("supplier", x.supplier)?._key), lasts = !suppliers.length && !b.noLead.some((x) => only.has(x.key)) && !b.late.some(theirs) && !b.unmatched.some(theirs) && !b.ask.some(theirs);
  return { ...b, suppliers, lines: sum((g) => g.rows.length - (g.waiting ?? 0)), waiting: sum((g) => g.waiting ?? 0), odd: sum((g) => g.odd), short: sum((g) => g.short), none: [], adrift: (b.adrift ?? []).filter(theirs), noLead: b.noLead.filter((x) => only.has(x.key)), uncounted: [], unread: [], ask: b.ask.filter(theirs), unmatched: b.unmatched.filter(theirs), on_way: (b.on_way ?? []).filter(theirs), late: b.late.filter(theirs), out: b.out.filter(theirs), watch: b.watch.filter(theirs), unkept: (b.unkept ?? []).filter((x) => only.has(ont.get("supplier", x)?._key)), unsaid: (b.unsaid ?? []).filter((x) => only.has(ont.get("supplier", x)?._key)), lagging: (b.lagging ?? []).filter((x) => only.has(ont.get("supplier", x)?._key)), guessed: (b.guessed ?? []).filter(theirs), about: suppliers.reduce((t, g) => t + g.rows.filter((x) => x.open).length, 0), lasts: lasts && !b.out.some(theirs) && !(b.adrift ?? []).some(theirs) && !b.watch.some(theirs) && b.daysOld <= OLD_DAYS };
}
/**
 * The questions only the owner can answer, above the orders, one at a time: how many are in one box, a box an item, kept on
 * the item (box_of); then how long after the goods each supplier bills, kept on the supplier (bill_days). Each is used from
 * then on and not asked again. Drawn as the sheet that fills in many at once, so it saves the way that one does.
 */
/** The same box on an item's own page, where the number is kept and can be changed. asked: its bills can't be read without it, or say otherwise. */
export function boxCard(ont, x, asked) {
  const fill = fillParts(ont, "item", ["box_of"]), title = "How many are in one box?";
  return fill.around(`<section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">${title}</h2></header><p class="bs-lead">${esc(asked ? asked : "How many you sell come in one the way you buy it. What is on hand and what one costs go by it.")}</p>`
    + `<div class="ws-scroll bs-scroll"><table class="ws-table bs-table"><thead><tr><th scope="col">Item</th><th scope="col">How many in one box</th></tr></thead><tbody><tr><th scope="row">${esc(x.item)}</th>${fill.box(x, "box_of", Boolean(asked && x.box_of != null))}</tr></tbody></table></div></section>`, true);
}
/** What it does to a number where nobody has said how late the bills come. */
const LATE_BILLS = "Until that is known, what they brought and billed later can be counted twice or not at all.";
function askCard(week, ont, mayBox) {
  const table = (kind, prop, xs, title, lede, cols, row) => {
    const fill = fillParts(ont, kind, [prop]), shown = xs.slice(0, SHOWN);
    return fill.around(`<section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">${esc(title)}</h2></header><p class="bs-lead">${esc(lede)}</p>`
      + `<div class="ws-scroll bs-scroll"><table class="ws-table bs-table"><thead><tr>${xs.length > 1 ? fill.tickAll : ""}${cols.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead><tbody>${shown.map((x) => `<tr>${xs.length > 1 ? fill.tick(x) : ""}${row(x)}${fill.box(x, prop, x.told)}</tr>`).join("")}</tbody></table></div>${xs.length > shown.length ? `<p class="bs-lead">${esc(`The first ${n(shown.length)} of ${n(xs.length)}.`)}</p>` : ""}</section>`, xs.length === 1);
  };
  const boxes = mayBox ? week.ask.filter((x) => x.id === "unit") : [], late = (week.lagging ?? []).map((who) => ont.get("supplier", who)).filter(Boolean);
  if (boxes.length) return table("item", "box_of", boxes, "How many are in one box?", `Your files don't settle it, so ${AMOUNTS.on ? `there is no number for ${boxes.length === 1 ? "this one" : "these"} yet` : `Hubris can't tell yet if ${boxes.length === 1 ? "this one is" : "these are"} running low`}. Type 1 if you and your supplier count it the same way. ${boxes.some((x) => x.told) ? "Where your files say otherwise you are asked once more, and then your number stands." : "You are asked once."}`, ["Item", "Supplier", "How many in one box"],
    (x) => `<th scope="row">${esc(x.item)}<p class="qt-why">${esc(x.why ?? x.says)}</p></th><td>${esc(x.supplier ? supplierSaid(x.supplier) : "")}</td>`);
  if (late.length) return table("supplier", "bill_days", late, "How many days after the goods does the bill come?", `Your files hold no orders to ${late.length === 1 ? "this supplier" : "these suppliers"}, so what came is known by the bills alone. ${LATE_BILLS} Type 0 if the bill comes with the goods. You are asked once.`, ["Supplier", "Days after the goods"], (x) => `<th scope="row">${esc(supplierSaid(x.supplier))}</th>`);
  return "";
}
/** One press narrows the screen to the lines whose number is in doubt; what is hidden is still ordered. */
const picks = (b) => (b?.odd ? `<div class="cu-picks by-picks" role="group" aria-label="Which lines to show"><button type="button" class="ws-btn" data-pw-show="all" aria-pressed="true">All ${n(b.lines + (b.waiting ?? 0))}</button><button type="button" class="ws-btn" data-pw-show="odd" aria-pressed="false">To check ${n(b.odd)}</button></div>` : "");

function ordersScreen(inputs, ont, { back, from, name, all }) {
  const theirs = from?.kind === "supplier" && from.keys, whole = !from || (from.kind !== "supplier" && !from.keys), seat = ont.seat, costs = seat.costs;
  // the week's orders are worked out for a week ahead, with the odd lines marked; any other list is that list
  const week = whole || theirs ? weekFor(buyingOf(inputs, { ont, whole: all, today: all.day }), theirs && new Set(from.keys.map((k) => ont.get("supplier", k)?._key ?? k)), ont) : null, stale = week?.state === "old", r = week ? { ...week, unread: 0, counted: week.state !== "count" } : listNow(inputs, ont, all, from);
  // nothing on this list was ever counted: there is no quantity to work out, so the screen does not say there is
  const bare = r.suppliers.length > 0 && r.suppliers.every((g) => g.rows.every((x) => x.on_hand == null)), list = Boolean(from?.keys) && from.kind !== "supplier", every = r.suppliers.flatMap((g) => g.rows), again = every.length > 0 && every.every((x) => x.again), filled = every.some((x) => x.order_qty > 0);
  // counted, and not low: nothing is worked out to order, and the empty box says why
  const calm = week ? [] : every.filter((x) => !(x.order_qty > 0) && x.on_hand != null && !x.check?.blank);
  const wait = week?.waiting ?? 0, inBlock = new Set(r.suppliers.map((g) => g.key)), lagKey = (who) => ont.get("supplier", who)?._key ?? null;
  const lede = week?.state === "orders" && !week.bare && !week.lines ? `${count(wait, "item")} from ${count(week.suppliers.length, "supplier")} ${wait === 1 ? "is" : "are"} running low, with no number yet. ${needed(week) ? `${needed(week)} Then Hubris works out how many of each.` : "Type how many you want."}`
    : week?.bare && week.state === "orders" ? `${count(week.lines, "item")} from ${count(week.suppliers.length, "supplier")}. ${fromSaid(week)} Type how many you want of each.`
    : week?.state === "orders" ? `${count(week.lines, "item")} from ${count(week.suppliers.length, "supplier")}. ${fromSaid(week)} Change any number, or untick what you don't want.${wait ? ` ${n(wait)} more ${wait === 1 ? "has" : "have"} no number yet and ${wait === 1 ? "isn't" : "aren't"} ordered. ${needed(week)}` : ""}`
    : stale ? (week.lines ? `${count(week.lines, "item")} looked low when your sales end, on ${dayShort(week.asOf)}. Others may be low by now.` : "")
    : week?.state === "none" ? ""
    : week?.state === "count" ? `${week.sheet ? `None of the ${count(week.sheet, "line")} on your stock count names an item you sell. Send it with the codes or names your invoices use, and Hubris ${week.bare ? "says what is running low" : "fills in how many"}.` : `Send a stock count and Hubris ${week.bare ? "says what is running low" : "fills in how many"}.`} Until then, here is what each item sold since you last bought it. Type how many you want.`
    : r.stale ? "Your sales are too old to work a number out from, so type how many you want."
    : bare ? `These items have no stock count yet, so type how many you want.${costs ? " The prices are from each supplier's last bill." : ""}`
    : again ? "What to order if the order that is overdue isn't coming. Change the number if you want to."
    : !AMOUNTS.on ? "Type how many you want of each."
    : !filled && every.some((x) => x.check?.blank) ? "What a number needs isn't in your files yet, so type how many you want."
    : !filled ? "None of these is running low, so no number is filled in. Type how many you want."
    : `${list ? "What is on your list" : "What is running low"}, from each supplier. The quantities are worked out from your count, your sales and how long they take to arrive. Change any of them.`;
  const head = `<p class="om-back"><a href="${week && whole ? "#home" : esc(back)}">← ${week && whole ? "Today" : esc(name ?? "Back")}</a></p><header class="ws-tool-h"><h1 class="ws-tool-t">${week ? ordersName() : "Purchase orders"}</h1>${lede ? `<p class="ws-tool-w">${esc(lede)}</p>` : ""}</header>${week?.counted && oldSaid(week) ? `<p class="by-old">${esc(oldSaid(week))}</p>` : ""}<p class="ow-note" role="status" aria-live="polite" data-business-said></p>`;
  const leftOut = r.none.length ? `<p>${count(r.none.length, "item")} left off, with no supplier on file: ${esc(r.none.slice(0, 6).map((x) => x.item).join(", "))}${r.none.length > 6 ? ` and ${n(r.none.length - 6)} more` : ""}.${mayTake(seat.role, "edit") ? ` <a href="${esc(businessHref({ thing: "item", sheet: "supplier" }))}">Fill in who supplies them</a>` : ""}</p>` : "", mayEdit = mayTake(seat.role, "edit"), mayBox = mayEdit && ont.editable("item").includes("box_of"), openBox = mayBox && Boolean(week?.ask.some((x) => x.id === "unit"));
  const more = !week ? "" : (week.state !== "count" && week.state !== "old" && seasonSaid(week.season) ? `<p>${esc(seasonSaid(week.season))}</p>` : "") + (week.noLead.length ? `<p>${esc(`${count(week.noLead.reduce((t, x) => t + x.items, 0), "item")} left off: nobody has said how many days ${listed(week.noLead.map((x) => supplierSaid(x.supplier)))} take${week.noLead.length === 1 ? "s" : ""} to arrive.`)}${mayEdit ? ` <a href="${esc(businessHref({ thing: "supplier", sheet: "lead_days" }))}">Fill in the days</a>, or send your purchase orders with the day each one came` : ""}</p>` : "")
    + (week.unread.length ? `<p>${esc(`${count(week.unread.length, "counted item")} left off: your sales give no quantity for ${week.unread.length === 1 ? "it" : "them"}.`)}</p>` : "")
    + some(week.unmatched, unmatchedOf, 12).map((x) => `<p>${esc(x)}</p>`).join("") + [aheadSaid(week.ahead, 12), week.state === "count" ? "" : workedSaid(week), week.state === "count" ? "" : unkeptSaid(week)].filter(Boolean).map((x) => `<p>${esc(x)}</p>`).join("")
    + (week.uncounted.length ? `<p>${esc(`${count(week.uncounted.length, "item")} you sell ${week.uncounted.length === 1 ? "isn't" : "aren't"} on your stock count, so ${week.uncounted.length === 1 ? "it is" : "they are"} not here: ${week.uncounted.slice(0, 6).join(", ")}${week.uncounted.length > 6 ? ` and ${n(week.uncounted.length - 6)} more` : ""}.`)}</p>` : "");
  // of every line of theirs, so said once, above them. Whoever may answer is asked in a table, once the boxes are known
  // one with an order here is asked at that order
  const late_ = (week?.lagging ?? []).filter((who) => !mayEdit || !inBlock.has(lagKey(who))), askLag = new Set(mayEdit ? (week?.lagging ?? []).map(lagKey) : []);
  const lag = late_.length && !(mayEdit && !openBox) ? `<p class="ow-line">${esc(`How many days after the goods ${late_.length === 1 ? `does ${supplierSaid(late_[0])}'s bill` : `do the bills of ${listed([...late_.slice(0, 4).map(supplierSaid), ...(late_.length > 4 ? [`${n(late_.length - 4)} more`] : [])])}`} come? ${LATE_BILLS}`)}${mayEdit ? ` <a href="${esc(businessHref({ thing: "supplier", sheet: "bill_days" }))}">Fill in the days</a>` : ""}</p>` : "", often = week ? [guessedSaid(week), unnamedSaid(week)].filter(Boolean).map((x) => `<p class="ow-line">${esc(x)}</p>`).join("") : "";
  // what is said to be on its way from one with nothing to order now
  const ways = (week?.on_way ?? []).map((w) => ({ w, key: ont.get("supplier", w.supplier)?._key })).filter((x) => x.key).map(({ w, key }) => wayKept(key, supplierSaid(w.supplier), w, w.partly)).join("");
  // not ordered, and not certain to last: by name, first
  const near = week && (week.out.length || week.watch.length || week.adrift?.length) ? `<p>Not ordered this week, and worth a look:</p><ul class="mk-late">${[...week.out.map((x) => [x, outOf(x), {}, "Open it"]), ...week.watch.map((x) => [x, `${x.item}: ${x.says}`, { batch: "purchase_order" }, "Order it"])].slice(0, 24).map(([x, says, to, ask]) => `<li>${esc(says)} <a href="${esc(businessHref({ thing: "item", key: x.key, ...to }))}">${ask}</a></li>`).join("")}${(week.adrift ?? []).slice(0, 24).map((x) => `<li>${esc(x.says)}</li>`).join("")}</ul>` : "";
  const lateBy = [...Map.groupBy(week?.late ?? [], (x) => x.key).values()], late = week?.late.length ? `<p>These are left off because an order that is overdue still counts as on its way. If it isn't coming, order again.</p><ul class="mk-late">${lateBy.slice(0, 12).map(([x, ...more]) => `<li>${esc(more.length ? `${x.item}: ${listed([x, ...more].map((o) => `${n(o.qty)}${o.po ? ` on ${o.po}` : ""} (ordered ${dayShort(o.day)})`))}, from ${supplierSaid(x.supplier)}.` : `${x.item}: ${n(x.qty)}${x.po ? ` on ${x.po}` : ""}, from ${supplierSaid(x.supplier)}, ordered ${dayShort(x.day)}.`)} <a href="${esc(businessHref({ thing: "item", key: x.key, batch: "purchase_order" }))}">Order again</a></li>`).join("")}</ul>${lateBy.length > 12 ? `<p>And ${n(lateBy.length - 12)} more.</p>` : ""}` : "";
  // who may answer is asked in a table of its own above the orders; anyone else reads the question
  const boxes = (week && !week.bare ? countAsk(week) : "") + (week && mayEdit ? askCard({ ...week, lagging: late_ }, ont, mayBox) : ""), onIt = new Set(week?.waiting ? r.suppliers.flatMap((g) => g.rows.map((x) => x.key)) : []);
  // what stands on an order with its box empty says there what it waits for
  const asked = (week?.ask ?? []).filter((x) => !onIt.has(x.key) && !(openBox && x.id === "unit"));
  const ask = asked.length ? `<p>${AMOUNTS.on ? "These are left with no number yet" : "These may be running low"}: ${asked.some((x) => x.id === "unit") ? `your files don't settle ${AMOUNTS.on ? "what it takes to work one out" : "how many come in one"}` : "what it takes to work one out isn't in your files"}.</p><ul class="mk-late">${asked.slice(0, 24).map((x) => `<li>${x.id === "unit" && !mayBox ? esc(`${x.item}: ${x.why} ${x.who}`) : `${esc(`${x.item}: ${x.says}`)} <a href="${esc(businessHref({ thing: "item", key: x.key, batch: "purchase_order" }))}">Type how many</a>`}</li>`).join("")}</ul>${asked.length > 24 ? `<p>And ${n(asked.length - 24)} more.</p>` : ""}` : "";
  const left = ask || near || late || leftOut || more ? `<section class="ws-card mk-left">${ask}${near}${late}${leftOut}${more}</section>` : "";
  if (!r.suppliers.length) {
    const say = !r.counted && (whole || !r.none.length) ? "Send a stock count, one line an item with how many you have and the day you counted, and your supplier bills. Then Hubris works out what is running low" + (AMOUNTS.on ? " and how many to order." : ".")
      : !week && r.none.length ? "Nothing here has a supplier on file yet." : week?.noLead.length ? `Hubris can't ${AMOUNTS.on ? "work these orders out" : "tell what is running low"} until it knows how long the suppliers take.` : stale ? "Nothing looked low when your sales end, and too much time has passed since to say so now." : week ? noneSaid(week) : "Nothing here needs ordering: it is either not running low or already on its way.";
    return `${head}<p class="ow-line">${esc(say)}</p>${boxes}${lag}${ways}${left}${madeBefore(inputs)}`;
  }
  const last = lastWords(inputs.setup, "purchase_order"), numbers = nextNumbers(inputs, r.suppliers.length), shown = r.suppliers.slice(0, MAX_PAGES);
  return head + (calm.length && filled ? `<p class="ow-line">${count(calm.length, "item")} on here ${calm.length === 1 ? "isn't" : "aren't"} running low, so ${calm.length === 1 ? "its number is" : "their numbers are"} yours to type.</p>` : "") + (r.unread && !bare && filled ? `<p class="ow-line">${count(r.unread, "item")} on here ${r.unread === 1 ? "has" : "have"} no reading of what to order, so the number is yours to type.</p>` : "")
    + boxes + lag + often + ways + `<form class="mk" data-paperwork="purchase_order" data-mode="${week ? "week" : "list"}" autocomplete="off" novalidate>${picks(week)}${shown.map((g, i) => orderCard(g, numbers[i], costs, bare, (k, asked) => mayBox && (asked || ont.get("item", k)?.box_of != null), { boxes: openBox, lag: askLag.has(g.key) })).join("")}${left}`
    + words("purchase_order", last, topFor(inputs, seat), box("ship", "Ship to, on every one", last.ship))
    + `${bar("Make the purchase orders")}</form>${madeBefore(inputs)}`;
}

// ── every other kind ──
function pagesScreen(inputs, ont, id, from, { back, name }) {
  const { kind, targets, left } = targetsOf(id, from.kind, from.keys, ont, inputs.setup), p = PAPERWORK[id], one = p.name, def = ont.kinds[from.kind];
  const title = id === "sheet" ? `A sheet for each ${def.name.toLowerCase()}` : `${one[0].toUpperCase()}${one.slice(1)}s`;
  const lede = { statement: "One page a customer: every invoice they have open and what is left to pay.", packing_list: "One page an order: what goes in the box, with no prices.", quote: "One page a quote, as you wrote it.",
    job_sheet: "One page a job: what to make, how many, what it takes and when it is due. No prices.", sheet: "One page each: everything you keep on it, and room to write." }[id];
  const head = `<p class="om-back"><a href="${esc(back)}">← ${esc(name ?? "Back")}</a></p><header class="ws-tool-h"><h1 class="ws-tool-t">${esc(title)}</h1><p class="ws-tool-w">${esc(lede)}</p></header>`;
  const off = left.map((x) => `<p class="ow-line">${esc(x)}</p>`).join("");
  if (!targets.length) return head + (off || `<p class="ow-line">${esc(`There is nothing here to make a ${one} for.`)}</p>`);
  const shown = targets.slice(0, SHOWN);
  let on = 0;   // ticked for them: never more than one go takes
  const rows = shown.map((t) => `<tr data-pw-row="${esc(t.key)}" data-last="${esc(t.last ?? "")}">${tick(t.title, t.on && (on += 1) <= MAX_PAGES)}<th scope="row">${esc(t.title)}</th><td>${esc(t.says)}</td></tr>`).join("");
  return `${head}${off}${targets.length > SHOWN ? `<p class="ow-line">${esc(`The first ${SHOWN} of ${n(targets.length)}. Open a list of the ones you want to make the rest.`)}</p>` : ""}${shown.length > MAX_PAGES ? `<p class="ow-line">${esc(`Up to ${MAX_PAGES} are made at a time. Tick all of them for the first ${MAX_PAGES}, and again after those are made for the rest.`)}</p>` : ""}<form class="mk" data-paperwork="${esc(id)}" data-kind="${esc(kind)}" data-one="${esc(one)}" data-most="${MAX_PAGES}" autocomplete="off" novalidate>`
    + `<section class="ws-card mk-card"><div class="ws-scroll"><table class="ws-table mk-table is-pages"><thead><tr>${tickAll}<th scope="col">${esc(ont.kinds[kind].name)}</th><th scope="col">What it says</th></tr></thead><tbody>${rows}</tbody></table></div></section>`
    + words(id, lastWords(inputs.setup, id), topFor(inputs, ont.seat)) + `${bar(`Make the ${one}s`)}</form>`;
}

// ── what was made, to print ──
/** One order as words to paste into an email. A box left to write in by hand is left off. */
const orderWords = (page) => messageOf({ ...page, business: page.business || "us", blocks: page.blocks.filter((b) => b.block !== "blank") });
function madeScreen(inputs, ont, whole, { batch, made, one }, { business, mayPrint }) {
  const top = letterheadOf(inputs.setup), noTop = top ? [] : [`Your address and phone aren't on file, so the top carries your name alone. ${mayWriteTop(ont.seat.role) ? "Type them where you make these." : "The owner or a manager types them."}`];
  const got = madeUnder(inputs.setup, made), hidden = "That is hidden for your role. The owner can change that in Settings, under Your people.";
  if (OFF_PAPERS.has(batch)) return plain(GONE, "What each customer has open is on their own page.", "#business");
  if (got.orders && batch === "purchase_order") {
    if (!mayMake(batch, "supplier", ont, mayPrint)) return plain("Purchase orders", hidden, "#business");
    const os = got.orders.filter((o) => !one || o.n === one);
    if (!os.length) return plain("That isn't kept here any more", "Open the list and make it again.", businessHref({ thing: "stock", batch }));
    const unpriced = os.reduce((t, o) => t + o.lines.filter((l) => l.each == null).length, 0);
    const notes = [...(business ? [] : ["Your business's name isn't on file, so the top of each page has no name on it."]), ...noTop, ...(os[0].ship ? [] : ["No delivery address was typed, so there is a line to write it on."]),
      ...(ont.seat.costs && unpriced ? [`${count(unpriced, "line")} ${unpriced === 1 ? "has" : "have"} no price.`] : []), "They count as on their way now, so these items won't show as running low. If one is never sent, say so under " + ordersName() + ", Made before."];
    const pages = os.map((o) => orderPage(o, { business, from: top, costs: ont.seat.costs })), each = `<ul class="by-each" aria-label="Each order">${os.map((o, i) => `<li><p><b>${esc(o.po)}</b> ${esc(o.supplier)}</p><div class="ws-actions"><button type="button" class="ws-btn" data-doc-one="${i}">Print or save</button><button type="button" class="ws-btn" data-pw-copy="${esc(orderWords(pages[i]))}">Copy</button></div></li>`).join("")}</ul><p class="ow-note" role="status" aria-live="polite" data-pw-copied></p>`;
    return documentsScreen(pages, { more: each, back: businessHref({ thing: "stock", batch }), backTo: ordersName(), name: `Purchase orders ${os.length > 1 ? `${os[0].po} to ${os.at(-1).po}` : os[0].po}`, notes });
  }
  const { run } = got;
  if (!run || run.doc !== batch || !Object.hasOwn(ont.kinds, run.kind)) return plain("That isn't kept here any more", "Open the list and make it again.", "#business");
  if (!mayMake(batch, run.kind, ont, mayPrint)) return plain(PAPERWORK[batch].ask, hidden, "#business");
  // each one holds nothing hidden from them (mayPrint), so it is filled from the whole map, as a single one is
  const doc = documentFor(batch, run.kind, ont), filled = run.keys.map((key) => ({ key, d: fillDocument(doc, whole, { key, business }) })), pages = filled.filter((x) => !x.d.say).map((x) => x.d), notes = new Map();
  for (const d of pages) for (const x of d.notes) notes.set(x, [...(notes.get(x) ?? []), d.number ?? d.thing?._title]);
  const gone = filled.length - pages.length;
  if (!pages.length) return plain(PAPERWORK[batch].ask, filled[0]?.d.say ?? "There is nothing left to print here.", businessHref({ thing: run.kind }));
  // said once when it is so of every page, and by name when it is of some
  const said = [...notes].map(([x, who]) => (who.length === pages.length ? x : `${who.slice(0, 4).join(", ")}${who.length > 4 ? ` and ${who.length - 4} more` : ""}: ${x}`));
  if (doc.reader === "customer") said.push(...noTop);
  if (batch === "statement" && !run.note) said.push("These don't say how to pay you. Type it under How to pay where you make them.");
  if (gone) said.push(`${count(gone, "page")} left out: there is nothing to print on ${gone === 1 ? "it" : "them"} any more.`);
  return documentsScreen(pages.map((d) => ({ ...d, from: top, ...(run.note ? { blocks: [...d.blocks, { block: "said", label: batch === "statement" ? "How to pay" : "Note", words: run.note }] } : {}) })),
    { back: businessHref({ thing: run.kind }), backTo: ont.kinds[run.kind].plural, name: `${doc.name}s ${run.day}`, notes: said });
}

export function paperScreen(inputs, params, { ont, whole, business = "", mayPrint, listed = () => null }) {
  const { batch, made, thing, key } = params, page = (body) => `<section class="ob" data-room-body="business">${body}</section>`;
  if (made) return page(madeScreen(inputs, ont, whole, params, { business, mayPrint }));
  const list = params.tool ? listed() : null, back = businessHref(at(params));
  if (params.tool && !list) return page(plain("Nothing to make here", "This list names nothing Hubris can make a page for, or it isn't yours to open.", back));
  const from = list ? { kind: list.kind, keys: list.keys } : thing && Object.hasOwn(ont.kinds, thing) ? { kind: thing, keys: key ? [key] : null } : { kind: "stock", keys: null };
  if (OFF_PAPERS.has(batch)) return page(plain(GONE, "What each customer has open is on their own page.", back));
  if (!paperworkOf(from.kind, ont).includes(batch)) return page(plain("Nothing to make here", `A ${PAPERWORK[batch].name} isn't made from ${ont.kinds[from.kind].plural.toLowerCase()}.`, back));
  if (!mayMake(batch, from.kind, ont, mayPrint)) return page(plain(PAPERWORK[batch].ask, "That is hidden for your role. The owner can change that in Settings, under Your people.", back));
  const ctx = { back, name: list ? params.tool : null };
  return page(batch === "purchase_order" ? ordersScreen(inputs, ont, { ...ctx, from, all: whole }) : pagesScreen(inputs, ont, batch, from, ctx));
}

export function paperworkAnswer(all, asked, { seat, day, mayPrint }) {
  const inputs = blind(all, seat), now = inputs?.today ?? day;
  if (!inputs?.rows?.length && !inputs?.bills?.length) return { say: "Send your invoices first." };
  const whole = ontologyOf(inputs), ont = mapFor(whole, seat);
  if (asked?.do === "back") return { ...takeBack(inputs, asked.n, { seat, day }), shown: { thing: "stock", batch: "purchase_order" } };
  if (asked?.do === "coming") return { ...sayComing(inputs, asked, { ont, seat, day: now }), shown: { thing: "stock", batch: "purchase_order" } };
  if (asked?.do === "count") return { ...sayCount(inputs, asked, { ont, seat, day: now }), shown: { thing: "stock", batch: "purchase_order" } };
  if (asked?.do === "bill_days") { const r = sheetAnswer(inputs, { kind: "supplier", changes: [{ key: asked.supplier, property: "bill_days", value: String(asked.days ?? ""), was: "" }] }, { day, seat }); return { ...r, ...(r.say ? { say: r.wrong?.[0]?.say ?? r.say } : { said: "Kept. What they brought before your count and billed after it is counted once." }), shown: { thing: "stock", batch: "purchase_order" } }; }
  if (asked?.do !== "make") return { say: "Not here." };
  const r = asked.doc === "purchase_order" ? makeOrders(inputs, asked, { ont, seat, day, worked: workedNow(inputs, ont, whole) }) : makePages(inputs, asked, { ont, seat, day, may: (id, kind) => mayMake(id, kind, ont, mayPrint) });
  return r.say ? r : { ...r, go: businessHref({ batch: String(asked.doc).trim(), made: r.run }) };
}
