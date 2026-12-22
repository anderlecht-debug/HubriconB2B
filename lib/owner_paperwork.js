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
 * Nothing here sends anything. Pure: no clock, no storage, no network.
 */
import { mapFor, businessHref, businessParams } from "./owner_business.js";
import { documentsScreen, daySaid } from "./document_page.js";
import { fillDocument } from "./document.js";
import { madeOrders } from "./made_orders.js";
import { mayTake, ontologyOf } from "./ontology.js";
import { runTool } from "./tool.js";
import { MAX_ORDER_LINES, MAX_PAGES, PAPERWORK, count, documentFor, lastWords, letterheadOf, mayWriteTop, madeUnder, makeOrders, makePages, nextNumbers, orderPage, orderRows, paperworkOf, takeBack, targetsOf } from "./paperwork.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => (x == null ? "" : Number(x).toLocaleString("en-US"));
/** Rows looked over on one screen, and rows of a list read for it. */
export const SHOWN = 200;
const READ = 2000, BEFORE = 20;

export function paperParams(sp) {
  const batch = sp.get("batch"), made = Number(sp.get("made")), one = Number(sp.get("one"));
  return { ...(batch && Object.hasOwn(PAPERWORK, batch) ? { batch } : {}), ...(Number.isInteger(made) && made > 0 ? { made, ...(Number.isInteger(one) && one > 0 ? { one } : {}) } : {}) };
}

/** May this person make it? A purchase order changes what counts as on its way; the rest only print what they may see. */
const mayMake = (id, kind, ont, mayPrint) => (id === "purchase_order" ? mayTake(ont.seat.role, "make_purchase_orders") : !ont.hides?.(kind) && mayPrint(ont, documentFor(id, kind, ont)));
const at = ({ tool = null, filter = {}, thing = null, key = null }) => (tool ? { tool, ...Object.fromEntries(Object.entries(filter).map(([k, v]) => [`f.${k}`, v])) } : { thing, key });

export function paperLinks(ont, kind, from, mayPrint) {
  return kind && Object.hasOwn(ont.kinds, kind) ? paperworkOf(kind, ont).filter((id) => mayMake(id, kind, ont, mayPrint))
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
function orderCard(g, po, costs, bare) {
  const rows = g.rows.map((r) => {
    const why = [r.prints !== r.item ? `Prints as "${r.prints}", as they bill it.` : "", ...r.waits.map((w) => `${n(w.qty)} already ordered on ${w.po}, ${daySaid(w.day)}.`)].filter(Boolean).join(" ");
    return `<tr data-pw-row="${esc(r.key)}" data-on-order="${esc(r.on_order ?? "")}">${tick(`Order ${r.item}`, r.order_qty > 0)}<th scope="row">${esc(r.item)}${r.code && r.code !== r.item ? ` <span class="mk-code">${esc(r.code)}</span>` : ""}${why ? `<p class="qt-why">${esc(why)}</p>` : ""}</th>`
      + (bare ? "" : `<td class="ws-num" data-l="On hand">${n(r.on_hand)}</td><td class="ws-num" data-l="On order">${n(r.on_order)}</td><td class="ws-num" data-l="Days left">${n(r.days_left)}</td>`)
      + `<td class="mk-box" data-l="How many to order"><input class="mk-in" name="qty" inputmode="decimal" maxlength="12" aria-label="How many ${esc(r.item)}" value="${esc(r.order_qty ?? "")}"></td>`
      + (costs ? `<td class="mk-box" data-l="Price each"><input class="mk-in" name="each" inputmode="decimal" maxlength="14" aria-label="Price each, ${esc(r.item)}" value="${esc(r.each == null ? "" : r.each < 1 || Math.abs(r.each * 100 - Math.round(r.each * 100)) > 1e-6 ? String(r.each) : r.each.toFixed(2))}"></td>` : "") + "</tr>";
  }).join("");
  return `<section class="ws-card mk-card" data-pw-order="${esc(g.key)}"><header class="ws-card-h"><h2 class="ws-label">${esc(g.supplier)}</h2><label class="mk-po">Order number <input class="mk-in" name="po" maxlength="30" value="${esc(po)}" aria-label="Order number for ${esc(g.supplier)}"></label></header>`
    + `<div class="ws-scroll"><table class="ws-table mk-table"><thead><tr>${tickAll}<th scope="col">Item</th>${bare ? "" : '<th scope="col" class="ws-num">On hand</th><th scope="col" class="ws-num">On order</th><th scope="col" class="ws-num">Days left</th>'}<th scope="col">How many to order</th>${costs ? '<th scope="col">Price each</th>' : ""}</tr></thead><tbody>${rows}</tbody></table></div><p class="mk-sum" data-pw-sum></p>`
    + (g.rows.length > MAX_ORDER_LINES ? `<p class="ow-note">One order holds up to ${MAX_ORDER_LINES} lines.</p>` : "") + "</section>";
}

/** What was made before, newest first: what became of each as the files since tell it, and a way to take one back. */
function madeBefore(inputs) {
  const all = madeOrders(inputs.setup);
  if (!all.length) return "";
  const lines = new Map();
  for (const p of inputs.pos ?? []) if (p.made) (lines.get(p.made) ?? lines.set(p.made, []).get(p.made)).push(p);
  const now = (o) => {
    if (o.back) return `Taken back ${daySaid(o.back)}.`;
    const xs = lines.get(o.n);
    if (!xs) return "In your own purchase orders now.";
    const still = xs.filter((p) => !p.received);
    if (!still.length) return `Arrived, by your bills to ${daySaid(xs.map((p) => p.received).sort().at(-1))}.`;
    return still.some((p) => p.lapsed) ? "Never seen on a bill, so it no longer counts as on its way." : still.length < xs.length ? "Part of it has arrived." : "On its way.";
  };
  // each opens alone, so one supplier is never handed another's prices; the ones made together also open together
  const together = new Map();
  for (const o of all) if (!o.back) together.set(o.run, (together.get(o.run) ?? 0) + 1);
  const set = (o) => { const k = together.get(o.run); together.delete(o.run); return k > 1 ? `<a class="ws-btn" href="${esc(businessHref({ batch: "purchase_order", made: o.run }))}">Open all ${k} made together</a>` : ""; };
  const rows = [...all].reverse().slice(0, BEFORE).map((o) => `<li class="mk-was"><p><b>${esc(o.po)}</b> to ${esc(o.supplier)}, ${esc(daySaid(o.day))}, ${count(o.lines.length, "line")}. ${esc(now(o))}</p>`
    + (o.back ? "" : `<div class="ws-actions"><a class="ws-btn" href="${esc(businessHref({ batch: "purchase_order", made: o.run, one: o.n }))}">Open to print</a>${set(o)}${lines.get(o.n)?.some((p) => !p.received) ? `<button type="button" class="ws-btn" data-pw-back="${o.n}">It was never sent</button>` : ""}</div>`) + "</li>").join("");
  return `<section class="ws-card mk-before"><header class="ws-card-h"><h2 class="ws-label">Made before <span class="om-count">${n(all.length)}</span></h2></header><ul>${rows}</ul>${all.length > BEFORE ? `<p class="ow-note">The last ${BEFORE} of ${n(all.length)}.</p>` : ""}</section>`;
}

function ordersScreen(inputs, ont, { back, from, name }) {
  const whole = !from || (from.kind !== "supplier" && !from.keys), r = orderRows(inputs, ont, from ?? {}), seat = ont.seat, costs = seat.costs;
  // nothing on this list was ever counted: there is no quantity to work out, so the screen does not say there is
  const bare = r.suppliers.length > 0 && r.suppliers.every((g) => g.rows.every((x) => x.on_hand == null)), list = Boolean(from?.keys) && from.kind !== "supplier";
  const lede = bare ? `These items have no stock count yet, so type how many you want.${costs ? " The prices are from each supplier's last bill." : ""}`
    : `${list ? "What is on your list" : "What is running low"}, from each supplier. The quantities are worked out from your count, your sales and how long they take to arrive. Change any of them.`;
  const head = `<p class="om-back"><a href="${esc(back)}">← ${esc(name ?? "Back")}</a></p><header class="ws-tool-h"><h1 class="ws-tool-t">Purchase orders</h1><p class="ws-tool-w">${esc(lede)}</p></header><p class="ow-note" role="status" aria-live="polite" data-business-said></p>`;
  const left = r.none.length ? `<section class="ws-card mk-left"><p>${count(r.none.length, "item")} left off, with no supplier on file: ${esc(r.none.slice(0, 6).map((x) => x.item).join(", "))}${r.none.length > 6 ? ` and ${n(r.none.length - 6)} more` : ""}.${mayTake(seat.role, "edit") ? ` <a href="${esc(businessHref({ thing: "item", sheet: "supplier" }))}">Fill in who supplies them</a>` : ""}</p></section>` : "";
  if (!r.suppliers.length) {
    const say = !r.counted && (whole || !r.none.length) ? "Send a stock count, one line an item with how many you have and the day you counted, and your supplier bills. Then Hubris works out what is running low and how many to order."
      : r.none.length ? "Nothing here has a supplier on file yet." : "Nothing here needs ordering: it is either not running low or already on its way.";
    return `${head}<p class="ow-line">${esc(say)}</p>${left}${madeBefore(inputs)}`;
  }
  const last = lastWords(inputs.setup, "purchase_order"), numbers = nextNumbers(inputs, r.suppliers.length), shown = r.suppliers.slice(0, MAX_PAGES);
  return head + (r.unread && !bare ? `<p class="ow-line">${count(r.unread, "item")} on here ${r.unread === 1 ? "has" : "have"} no reading of what to order, so the number is yours to type.</p>` : "")
    + `<form class="mk" data-paperwork="purchase_order" autocomplete="off" novalidate>${shown.map((g, i) => orderCard(g, numbers[i], costs, bare)).join("")}${left}`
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
  const rows = shown.map((t) => `<tr data-pw-row="${esc(t.key)}">${tick(t.title, t.on)}<th scope="row">${esc(t.title)}</th><td>${esc(t.says)}</td></tr>`).join("");
  return `${head}${off}${targets.length > SHOWN ? `<p class="ow-line">${esc(`The first ${SHOWN} of ${n(targets.length)}. Open a list of the ones you want to make the rest.`)}</p>` : ""}<form class="mk" data-paperwork="${esc(id)}" data-kind="${esc(kind)}" data-one="${esc(one)}" autocomplete="off" novalidate>`
    + `<section class="ws-card mk-card"><div class="ws-scroll"><table class="ws-table mk-table is-pages"><thead><tr>${tickAll}<th scope="col">${esc(ont.kinds[kind].name)}</th><th scope="col">What it says</th></tr></thead><tbody>${rows}</tbody></table></div></section>`
    + words(id, lastWords(inputs.setup, id), topFor(inputs, ont.seat)) + `${bar(`Make the ${one}s`)}</form>`;
}

// ── what was made, to print ──
function madeScreen(inputs, ont, whole, { batch, made, one }, { business, mayPrint }) {
  const top = letterheadOf(inputs.setup), noTop = top ? [] : [`Your address and phone aren't on file, so the top carries your name alone. ${mayWriteTop(ont.seat.role) ? "Type them where you make these." : "The owner or a manager types them."}`];
  const got = madeUnder(inputs.setup, made), hidden = "That is hidden for your role. The owner can change that in Settings, under Your people.";
  if (got.orders && batch === "purchase_order") {
    if (!mayMake(batch, "supplier", ont, mayPrint)) return plain("Purchase orders", hidden, "#business");
    const os = got.orders.filter((o) => !one || o.n === one);
    if (!os.length) return plain("That isn't kept here any more", "Open the list and make it again.", businessHref({ thing: "stock", batch }));
    const unpriced = os.reduce((t, o) => t + o.lines.filter((l) => l.each == null).length, 0);
    const notes = [...(business ? [] : ["Your business's name isn't on file, so the top of each page has no name on it."]), ...noTop, ...(os[0].ship ? [] : ["No delivery address was typed, so there is a line to write it on."]),
      ...(ont.seat.costs && unpriced ? [`${count(unpriced, "line")} ${unpriced === 1 ? "has" : "have"} no price.`] : []), "They count as on their way now, so these items won't show as running low. If one is never sent, say so under Purchase orders, Made before."];
    return documentsScreen(os.map((o) => orderPage(o, { business, from: top, costs: ont.seat.costs })), { back: businessHref({ thing: "stock", batch }), backTo: "Purchase orders", name: `Purchase orders ${os.length > 1 ? `${os[0].po} to ${os.at(-1).po}` : os[0].po}`, notes });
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
  if (!paperworkOf(from.kind, ont).includes(batch)) return page(plain("Nothing to make here", `A ${PAPERWORK[batch].name} isn't made from ${ont.kinds[from.kind].plural.toLowerCase()}.`, back));
  if (!mayMake(batch, from.kind, ont, mayPrint)) return page(plain(PAPERWORK[batch].ask, "That is hidden for your role. The owner can change that in Settings, under Your people.", back));
  const ctx = { back, name: list ? params.tool : null };
  return page(batch === "purchase_order" ? ordersScreen(inputs, ont, { ...ctx, from }) : pagesScreen(inputs, ont, batch, from, ctx));
}

export function paperworkAnswer(inputs, asked, { seat, day, mayPrint }) {
  if (!inputs?.rows?.length && !inputs?.bills?.length) return { say: "Send your invoices first." };
  const ont = mapFor(ontologyOf(inputs), seat);
  if (asked?.do === "back") return { ...takeBack(inputs, asked.n, { seat, day }), shown: { thing: "stock", batch: "purchase_order" } };
  if (asked?.do !== "make") return { say: "Not here." };
  const r = asked.doc === "purchase_order" ? makeOrders(inputs, asked, { ont, seat, day }) : makePages(inputs, asked, { ont, seat, day, may: (id, kind) => mayMake(id, kind, ont, mayPrint) });
  return r.say ? r : { ...r, go: businessHref({ batch: String(asked.doc).trim(), made: r.run }) };
}
