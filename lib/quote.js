/**
 * Writing a quote (docs/build/DOCUMENTS.md): the owner says what and how many, and Hubris fills each price from the
 * price agreed with that customer, or the last one they paid, and says which. The quote and its lines are kept on the
 * map (lib/ontology.js quote and quote_line) and print as one page (lib/document.js).
 *
 *   priceFor(ont, customer, item, day)       { price, why, note }, price null where they never bought it
 *   readQuote(ont, asked, { today, right })  what the form sent, priced: { customer, date, lines, total, say? }
 *   quoteScreen(ont, customer, quote, o)     the form, filled as far as it is
 *   keepQuote(inputs, ont, quote, o)         { setup, log, quote } to keep, or { say }
 *
 * A price Hubris shows under Worth a look (lib/odd.js) is never filled: the last one before it is, and the line says which
 * was passed over and why. right: the ones the owner said are right (setup.right), which are filled as any other.
 *
 * A price is filled only from this customer's own prices. One they have never paid is never guessed: the box waits for
 * the owner, with their last price to anyone said beside it. A price shown for one item or day is never kept for another. Pure: no clock, no storage, no network.
 */
import { fold, maxEntered } from "./ontology.js";
import { kindTile } from "./icons.js";
import { printed } from "./document_page.js";
import { searchAll } from "./ontology_search.js";
import { oddPrices, slipped } from "./odd.js";

export const MAX_QUOTE_LINES = 40;
/** A form past the limit comes back whole, so the owner chooses what to clear. Past this it is not one a person wrote. */
const MOST_READ = 200;
/** How many of the owner's items the item box offers, the ones that sell most first. Any other can still be typed. */
const OFFERED = 500;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const tidy = (s, max) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? "") && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const money = (v) => printed(v, { type: "number", unit: "$" });
const day = (v) => printed(v, { type: "date" });
/** A line's dollars to the cent; the fixed step first, so 1.005 at 100 is not lost to how a computer holds it. */
const amountOf = (qty, price) => Math.round(Number((qty * price * 100).toFixed(4))) / 100;
const sum = (xs) => Math.round(xs.reduce((s, x) => s + x * 100, 0)) / 100;
/** What is written after a count or a price and is no part of it: "12 boxes", "$44.50 ea". Never k, m or a dozen, which change the number. */
const UNITS = /\s*(?:(?:\/|per)\s*)?(?:ea|each|pcs?|pieces?|box(?:es)?|cases?|pairs?|packs?|units?|rolls?|bags?|gal(?:lons?)?|lbs?|ft|feet)\.?$/i;
/** A number as a business writes it: 1,234.5 or $2.50. Any other comma ("2,50") is not read as one, since either reading would be a guess. */
const number = (v) => {
  const t = String(v ?? "").trim().replace(UNITS, "");
  if (String(v ?? "").trim() === "") return null;
  const m = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d*)(\.\d{0,6})?$/.exec(t), s = m ? `${m[1].replace(/,/g, "")}${m[2] ?? ""}` : "";
  return /\d/.test(s) ? Number(s) : NaN;
};

/** What a price and a count come to is the line's own amount; where it is not, the price that makes it. */
function eachOn(l) {
  const unit = l.unit_price_usd ?? null, qty = l.qty ?? null, amount = l.amount_usd ?? null;
  if (qty < 0 || amount < 0 || amount === 0 || (unit != null && unit < 0) || (unit === 0 && amount == null)) return null;   // a credit, a return, a free sample
  if (qty == null || qty === 0 || amount == null) return { each: unit > 0 ? unit : null, note: unit > 0 ? "" : `They bought it for ${money(amount)}, with no count on the line, so the price of one can't be read.` };
  if (unit > 0 && amountOf(qty, unit) === amount) return { each: unit, note: "" };
  // a unit price rounded to the cent (0.04 for 0.0425), one per hundred, a discount, or none on the line: what they paid for one is the amount over the count
  let each = Number((amount / qty).toFixed(6));
  for (let p = 2; p < 6; p++) { const v = Number((amount / qty).toFixed(p)); if (amountOf(qty, v) === amount) { each = v; break; } }
  if (!(each > 0)) return { each: null, note: "" };
  return { each, note: ` Worked out from that line's total, ${money(amount)} for ${qty.toLocaleString("en-US")}${unit > 0 ? `, where its unit price reads ${money(unit)}` : ""}.` };
}
/** The lines of a customer or an item that are sales, the oldest first. */
const salesIn = (lines) => lines.flatMap(({ l, date }) => { const p = eachOn(l); return p ? [{ ...p, date, at: l._cite?.lines?.[0] ?? 0, key: l._key, name: l.item, account: l.account }] : []; })
  .sort((a, b) => (a.date === b.date ? a.at - b.at : a.date < b.date ? -1 : 1));

/**
 * What pricing this customer's lines reads, worked out once: their own sales of each item (what they paid, and what
 * they call it), and the owner's items by code and by name, every one that bears it.
 */
function deskOf(ont, customer, right = []) {
  const lines = new Map(), sales = new Map(), codes = new Map(), names = new Map(), bares = new Set();
  for (const i of ont.things("item")) if (!i.code) bares.add(i._key);
  /** The item a line is for: a line with no code is the item with no code of that name, where there is one. */
  const itemOn = (l) => (!l.code && bares.has(fold(l.item)) ? ont.get("item", fold(l.item)) : ont.linked(l, "line_item")[0]);
  for (const o of ont.linked(customer, "places")) for (const l of ont.linked(o, "has_line")) {
    const item = itemOn(l);
    if (item) (lines.get(item._key) ?? lines.set(item._key, []).get(item._key)).push({ l, date: l.date ?? o.date });
  }
  for (const [k, xs] of lines) { const s = salesIn(xs); if (s.length) sales.set(k, s); }
  const name = (words, key) => { const f = fold(words); if (f) (names.get(f) ?? names.set(f, new Set()).get(f)).add(key); };
  for (const i of ont.things("item")) { if (i.code) codes.set(fold(i.code), i._key); name(i.item, i._key); }
  for (const [key, xs] of sales) for (const x of xs) name(x.name, key);
  /** The item some words name: { item, byCode }, { several } where more than one could be meant, or neither. */
  const find = (words) => {
    const f = fold(words), code = codes.get(f), item = (k) => ont.get("item", k);
    const bearing = [...(names.get(f) ?? [])].map(item), bare = bearing.find((i) => !i.code);
    if (code) return { item: item(code), byCode: true, beside: bearing.filter((i) => i._key !== code) };
    // sold with no code and billed with one, it is one item: the bill gives it its cost, and it is no second choice
    const billed = bare ? bearing.filter((i) => i.code && !(i.accounts > 0)) : [], found = bearing.filter((i) => !billed.includes(i));
    if (bare) return { item: bare, beside: found.filter((i) => i !== bare), cost: bare.last_cost_usd ?? billed.find((i) => i.last_cost_usd > 0)?.last_cost_usd ?? null };   // the others can be asked for by code, this one only by its name
    if (found.length > 1) return { item: null, several: found };
    const key = found.length ? null : ont.itemByName(words);
    return { item: found[0] ?? (key ? item(key) : null) };
  };
  const agreed = ont.linked(customer, "agreed").map((a) => ({ a, ...(a.code ? { item: ont.get("item", codes.get(fold(a.code)) ?? "") } : find(a.item)) }));
  let all = null, odd = null;
  /** The odd line a sale is, or null. One at the very price a customer's odd line has is as odd: Worth a look says a price twice typed once. */
  const oddIn = (sold) => {
    odd ??= oddPrices(ont, { right });
    const off = odd.size ? sold.filter((x) => odd.has(x.key)) : [];
    return (x) => odd.get(x.key) ?? odd.get(off.find((o) => odd.get(o.key).what === "price" && o.account === x.account && o.each != null && x.each != null && Math.abs(o.each - x.each) <= x.each * 1e-4)?.key) ?? null;
  };
  /** The last sale of an item to anyone that has a price each, and not one that looks off. */
  const lastToAnyone = (i) => {
    if (!all) { all = new Map(); for (const l of ont.things("order_line")) { const x = itemOn(l); if (x) (all.get(x._key) ?? all.set(x._key, []).get(x._key)).push({ l, date: l.date ?? "" }); } }
    const sold = salesIn(all.get(i._key) ?? []), oddOn = oddIn(sold);
    return sold.findLast((x) => x.each != null && !oddOn(x)) ?? null;
  };
  return { sales, names, find, agreed, lastToAnyone, oddIn, called: (i) => sales.get(i._key)?.at(-1)?.name ?? null };
}

/** Why a price on this customer's own invoice was passed over, as the owner would check it. */
function passedSaid(x, r) {
  const each = (v) => money(Number(v.toFixed(4))), n = (v) => v.toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 1 : 0 });
  if (r.what === "sum") return `Their line of ${day(x.date)} doesn't add up: ${r.qty.toLocaleString("en-US")} at ${each(r.unit)} comes to ${money(amountOf(r.qty, r.unit))}, and it says ${money(r.amount)}. So its price was not used.`;
  if (r.what === "unit") return `Their line of ${day(x.date)} is ${r.qty.toLocaleString("en-US")} at ${each(r.each)} each, where they took about ${n(r.usual_qty)} at ${each(r.was)} before. It may be counted another way, such as a box instead of one, so it was not used.`;
  const range = each(r.low) === each(r.high) ? each(r.low) : `${each(r.low)} to ${each(r.high)}`;
  return `Their line of ${day(x.date)} says ${each(x.each)} each, where ${r.self ? "they" : "others"} paid ${range} the last ${r.times} times. ${slipped(r) ? "That reads like a slipped decimal" : "That is far off"}, so it was not used.`;
}

/** The price for one of the owner's items to this customer on a day, and where it comes from. Never another customer's. */
export function priceFor(ont, customer, item, on, desk = deskOf(ont, customer)) {
  const held = desk.agreed.filter(({ a }) => a.from <= on && (!a.to || a.to >= on));
  const agreed = held.filter((x) => x.item?._key === item._key).sort((x, y) => (x.a.from < y.a.from ? 1 : -1))[0]?.a;
  if (agreed) return { price: Number(agreed.unit_price_usd.toFixed(6)), why: `the price agreed from ${day(agreed.from)}${agreed._ai?.includes("unit_price_usd") ? ", as your AI gave it" : ""}`, note: "" };
  // an agreed price that names no code, where more than one item has that name, could be for either
  const unsure = held.find((x) => (x.several ?? x.beside)?.some((i) => i._key === item._key))?.a;
  const more = unsure ? ` A price is agreed for "${unsure.item}", and more than one of your items has that name, so it was not used here.` : "";
  const every = desk.sales.get(item._key) ?? [], oddOn = desk.oddIn(every), sold = every.filter((x) => !oddOn(x)), last = sold.at(-1);
  // what came after the price used and was passed over, the latest said and the rest counted
  const passed = every.slice(last ? every.indexOf(last) + 1 : 0), p = passed.at(-1);
  const over = p ? `${passedSaid(p, oddOn(p))}${passed.length > 1 ? ` ${passed.length - 1 === 1 ? "One more line" : `${passed.length - 1} more lines`} before it ${passed.length === 2 ? "was" : "were"} passed over too.` : ""}` : "";
  // the price the owner has since set on it stands over a lower one paid before that day (lib/ontology.js set_price)
  const set = item.list_price_usd > 0 ? { price: item.list_price_usd, on: item._edited?.list_price_usd ?? null, ai: Boolean(item._ai?.includes("list_price_usd")) } : null;
  if (set && (!last || last.each == null || (last.each < set.price && !(set.on && last.date > set.on)))) {
    return { price: set.price, why: `the price ${set.ai ? "your AI gave, with your yes" : "you set"}${set.on ? ` on ${day(set.on)}` : ""}`, note: `${last?.each != null ? ` They last paid ${money(last.each)}, on ${day(last.date)}.` : ""}${more}` };
  }
  if (last && last.each != null) {
    const others = [...new Set(sold.filter((x) => x.date === last.date && x.each != null && x.each !== last.each).map((x) => money(x.each)))];
    return { price: last.each, why: p ? `what they paid on ${day(last.date)}` : `what they last paid, on ${day(last.date)}`, note: `${over ? ` ${over}` : ""}${last.note}${others.length ? ` They also paid ${others.join(" and ")} that day.` : ""}${more}` };
  }
  if (last) return { price: null, why: last.note || `They bought it on ${day(last.date)}, and the price of one can't be read.`, note: `${over ? ` ${over}` : ""}${more}` };
  if (p) return { price: null, why: over, note: more };
  const any = desk.lastToAnyone(item);
  return { price: null, note: more, why: any ? `They have never bought this. Your last price to anyone was ${money(any.each)}.` : "They have never bought this, and no price for it is on file." };
}

/** A line's price as the form last showed it, so a change to its item or the day is seen: "f|day|price|item". */
const wasOf = (v) => { const m = /^([fo])\|([^|]*)\|([^|]*)\|(.*)$/s.exec(String(v ?? "")); return m ? { filled: m[1] === "f", date: m[2], price: m[3] === "" ? null : Number(m[3]), key: m[4] } : null; };

/** The owner's items a few words could mean, this customer's own first: said beside a line that names none, never filled in for them. */
function nearItems(ont, words, desk) {
  const hits = searchAll(ont, words, { only: "item", per: 50 }).kinds.find((k) => k.kind === "item")?.things.map((h) => ont.get("item", h.key)).filter(Boolean) ?? [];
  return [...hits.filter((i) => desk.sales.has(i._key)), ...hits.filter((i) => !desk.sales.has(i._key))].slice(0, 3);
}

export function readQuote(ont, asked, { today = null, right = [] } = {}) {
  const customer = ont.get("customer", String(asked?.customer ?? "").slice(0, 300));
  if (!customer) return { say: "That customer isn't in your files." };
  const date = String(asked?.date ?? ""), q = { customer, date, lines: [], total: null };
  const say = (m) => { q.say ??= m; };
  if (!isDay(date)) say("Set the quote's day.");
  else if (isDay(today) && Math.abs(Date.parse(date) - Date.parse(today)) > 366 * 86400000) say("The quote's day is more than a year from today. Check its year.");
  const given = (Array.isArray(asked?.lines) ? asked.lines : []).filter((l) => l && [l.item, l.qty, l.price].some((v) => tidy(v, 300) !== ""));
  if (given.length > MOST_READ) return { say: `A quote holds at most ${MAX_QUOTE_LINES} lines.` };
  if (given.length > MAX_QUOTE_LINES) say(`A quote holds at most ${MAX_QUOTE_LINES} lines, and this one has ${given.length}. Clear ${given.length - MAX_QUOTE_LINES} to keep it.`);
  if (!given.length) say("Add a line: what it is and how many.");
  const desk = deskOf(ont, customer, right);
  for (const [i, l] of given.entries()) {
    const words = tidy(l.item, 300), qty = number(l.qty), at = `Line ${i + 1}`;
    const { item = null, byCode = false, several = null, beside = [], cost = item?.last_cost_usd ?? null } = words ? desk.find(words) : {};
    const key = item?._key ?? "", was = wasOf(l.was);
    const p = item && isDay(date) ? priceFor(ont, customer, item, date, desk) : null;
    // a price Hubris filled for another item or day, or that has changed since, is looked up again; one the owner set for another item stands, once they have seen it there
    const sent = number(l.price), same = was != null && sent != null && sent === was.price, moved = same && was.key !== key, stale = same && was.filled && (moved || was.date !== date || (p?.price != null && p.price !== sent)), typed = stale ? null : sent;
    const line = { words, item, qty: Number.isFinite(qty) ? qty : null, price: Number.isFinite(typed) ? typed : null, qtyTyped: tidy(l.qty, 30), priceTyped: stale ? "" : tidy(l.price, 30), why: "", amount: null, unseen: false, prints: words, was: "" };
    // by its code, it prints as this customer's own invoices call it: an item's latest name can be another customer's wording
    const theirs = item ? desk.called(item) : null;
    if (byCode) line.prints = theirs ?? item.item;
    const near = words && !item && !several ? nearItems(ont, words, desk) : [];
    const asWritten = `Not one of your items, so it prints as you wrote it.${near.length ? ` Did you mean ${near.map((x) => (x.code ? `${x.item} (${x.code})` : x.item)).join(", or ")}?` : ""}`;
    if (!words) say(`${at} needs what it is.`);
    if (several) say(`${at}: more than one of your items is called "${words}". Write its code.`);
    if (!(qty > 0)) say(`${at} needs how many, as a number over 0.`);
    if (Number.isNaN(typed)) say(`${at}'s price is a number, like 1,250 or 2.50, to 6 decimals at most.`);
    let filled = false;
    if (several) line.why = `More than one of your items has this name: ${several.map((x) => x.code ?? x.item).slice(0, 6).join(", ")}. Write the code of the one you mean.`;
    else if (typed == null) {
      line.price = p?.price ?? null; filled = line.price != null;
      line.why = filled ? `Filled from ${p.why}.${p.note}` : p ? `${p.why} Set a price.${p.note}` : words && !item ? `${asWritten} Set a price.` : "";
      if (!filled) say(`${at} needs a price.`);
    } else if (p?.price != null) line.why = `${p.price === typed ? `This is ${p.why}.` : `Your price. ${money(p.price)} is ${p.why}.`}${p.note}`;
    else if (p) line.why = `Your price. ${p.why}${p.note}`;
    else if (words && !item) line.why = asWritten;
    if (typed != null && moved && !was.filled) { line.why = `This price was set for something else. Check it. ${line.why}`; line.unseen = true; }
    if (beside?.length) line.why = `${byCode ? "Read as a code. Another of your items has this for its name" : "The one with no code. For another of that name, write its code"}: ${beside.map((x) => x.code ?? x.item).slice(0, 6).join(", ")}. ${line.why}`;
    if (item?.code && !theirs) line.why = `Prints as "${line.prints}", the name on ${item.accounts > 0 ? "other customers' invoices" : "your supplier's bill"}. Check that it fits this customer. ${line.why}`;
    else if (byCode) line.why = `Prints as "${line.prints}". ${line.why}`;
    else if (item?.code) line.why = `Prints with your code ${item.code}. ${line.why}`;
    if (item?.code && was?.key !== key) line.unseen = true;   // what a line prints as, its code with it, is seen before it is kept
    if (filled) line.unseen = true;
    // a bill's cost is kept to the cent, so a price inside that rounding is not said to be below it
    if (cost > 0 && line.price != null && cost - line.price > 0.005 + 1e-9) line.why += ` Below your last cost, ${money(cost)}.`;
    if (item?.cost_open) line.why += " What it costs you isn't known yet: say how many are in one box on its own page.";
    if (line.price != null || key) line.was = `${filled || (was?.filled && was.price === line.price) ? "f" : "o"}|${date}|${line.price ?? ""}|${key}`;
    if (line.qty > 0 && line.price != null) line.amount = amountOf(line.qty, line.price);
    q.lines.push(line);
  }
  if (q.lines.length && q.lines.every((l) => l.amount != null)) q.total = sum(q.lines.map((l) => l.amount));
  return q;
}

/** A filled price as the owner would type it: 2265.5 as 2265.50, 0.0425 as it is. */
const typedPrice = (v) => (Math.abs(v * 100 - Math.round(v * 100)) < 1e-9 ? v.toFixed(2) : String(v));
const row = (l = {}) => `<tr data-quote-line><td data-l="Item or work"><input name="item" list="qt-items" maxlength="300" autocorrect="off" spellcheck="false" aria-label="Item or work" value="${esc(l.words)}">${l.why ? `<p class="qt-why">${esc(l.why)}</p>` : ""}</td>`
  + `<td data-l="How many"><input name="qty" inputmode="decimal" maxlength="30" aria-label="How many" value="${esc(l.qtyTyped)}"></td>`
  + `<td data-l="Price each"><input name="price" inputmode="decimal" maxlength="30" aria-label="Price each" placeholder="${l.words && l.price == null ? "Set a price" : "Filled for you"}" value="${esc(l.priceTyped === "" && l.price != null ? typedPrice(l.price) : l.priceTyped)}"><input type="hidden" name="was" value="${esc(l.was)}"></td>`
  + `<td class="ws-num" data-l="Amount">${l.amount == null ? "" : esc(money(l.amount))}</td></tr>`;

export function quoteScreen(ont, customer, q = null, { date = "", back = "#business", said = "" } = {}) {
  const items = [...ont.things("item")].filter((i) => i.sold !== false).sort((a, b) => (b.sales_usd ?? 0) - (a.sales_usd ?? 0)).slice(0, OFFERED);
  // offered as this customer's own invoices call each; one whose name another item bears is offered by its code
  const desk = deskOf(ont, customer);
  const offer = (i) => { const called = desk.called(i) ?? i.item; return i.code && desk.names.get(fold(called))?.size > 1 ? [i.code, called] : [called, i.code ?? ""]; };
  const blanks = Math.max(1, 3 - (q?.lines.length ?? 0));
  return `<div class="qt"><p class="om-back"><a href="${esc(back)}">← ${esc(customer.account)}</a></p>`
    + `<form class="ws-card qt-form" data-quote data-customer="${esc(customer._key)}" autocomplete="off"><header class="ws-card-h">${kindTile("quote")}<h1 class="ws-tool-t">Quote for ${esc(customer.account)}</h1></header><div class="qt-body">`
    + `<p class="qt-lede">Say what and how many. Leave a price empty and Hubris fills it from the price you agreed with them, or the last one they paid.</p>`
    + `<label class="ob-in qt-day"><span class="ob-in-l">Day</span><input type="date" name="date" value="${esc(q?.date || date)}" required></label>`
    + `<div class="ws-scroll"><table class="ws-table qt-table"><thead><tr><th scope="col">Item or work</th><th scope="col">How many</th><th scope="col">Price each</th><th scope="col" class="ws-num">Amount</th></tr></thead>`
    + `<tbody>${(q?.lines ?? []).map(row).join("")}${row().repeat(blanks)}</tbody></table></div>`
    + `<datalist id="qt-items">${items.map(offer).map(([v, label]) => `<option value="${esc(v)}">${esc(label)}</option>`).join("")}</datalist>`
    + `<p class="qt-total">${q?.total == null ? "" : `Total <b>${esc(money(q.total))}</b>`}</p>`
    + `<p class="ow-note" role="status" aria-live="polite" data-quote-said>${esc(said)}</p>`
    + `<div class="ws-actions"><button type="button" class="ws-btn" data-quote-add>Add a line</button><button type="submit" class="ws-btn" data-quote-do="price">Fill the prices</button><button type="submit" class="ws-btn ws-btn-1" data-quote-do="keep">Keep and print</button></div>`
    + `</div></form></div>`;
}

/**
 * The quote kept: one quote and its lines, added to what the owner entered. Only one with nothing left to fix, and
 * with every price seen by the owner first (a price filled just now goes back to them before it is kept).
 */
export function keepQuote(inputs, q, { on = null, nextId, who = "owner" }) {
  if (q.say) return { say: q.say };
  const setup = inputs.setup ?? {}, entered = setup.entered ?? {};
  const quotes = Array.isArray(entered.quote) ? entered.quote : [], lines = Array.isArray(entered.quote_line) ? entered.quote_line : [];
  const most = maxEntered("quote"), mostLines = maxEntered("quote_line");
  if (quotes.length >= most || lines.length + q.lines.length > mostLines) return { say: `Hubris holds ${most.toLocaleString("en-US")} quotes and ${mostLines.toLocaleString("en-US")} quote lines, and this one goes past that. Write to us to keep more.` };
  if (q.lines.some((l) => l.unseen)) return { say: "Something on this quote is new since you last looked: a price, or what a line prints as. Look it over, then keep it." };
  // a number any quote or any line has had is never given again, so no old line can land on this quote
  const id = nextId("quote", [...new Set([...quotes, ...lines].map((x) => x?.quote))].map((quote) => ({ quote })), setup), account = q.customer.account, kept = { day: on, by: "typed" };
  const added = [];
  for (const l of q.lines) added.push({ id: nextId("quote_line", [...lines, ...added], setup), quote: id, account, ...(l.item ? { item: l.item.item, ...(l.item.code ? { code: l.item.code } : {}) } : {}), what: l.prints, qty: l.qty, unit_price_usd: l.price, amount_usd: l.amount, ...kept });
  const what = q.lines.length === 1 ? q.lines[0].prints : `${q.lines.length} lines`;
  const quote = { quote: id, account, date: q.date, what, total_usd: q.total, status: "open", ...kept };
  return { quote: id, setup: { ...setup, entered: { ...entered, quote: [...quotes, quote], quote_line: [...lines, ...added] } },
    log: { what: "action_taken", detail: { action: "write_quote", kind: "customer", key: fold(account), args: { date: q.date, total_usd: q.total, lines: q.lines.length }, who, day: on, id } } };
}
