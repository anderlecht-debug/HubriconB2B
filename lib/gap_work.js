/**
 * The work on one row of Today, done before the owner opens it (docs/build/HANDS.md): what lib/today_panes.js draws and
 * lib/today_press.js acts on. Everything here is read from the owner's own files and what they have said in the app; what
 * isn't there is left out, never guessed.
 *
 *   workOf(g, { inputs, ont, person, business })   g: a gap as lib/map_gaps.js reads it, with its keys
 *     quiet         { months, usual, note, to, phone, last }
 *     talk          the same as quiet, for a customer on a list of theirs with nothing wrong that Today knows of
 *     supply        { months, buys: [{ name, href, qty, day, cost }], item, note }   a supplier, or an item bought from one
 *     unpaid        { usual, invoices, later, note, to, phone, last }   invoices: past their day, [{ key, no, day, due, late, days, usd }], and in
 *                   the note until unticked; later: not past due by files_to, the last day in the files, never in it
 *     dropped       { item, href, months, price, cost, note, to, phone, last }
 *     cost_up       { items: [{ key, name, href, was, cost, sell, keep, before, set, year, at, many, buyers }] }
 *     not_arrived   { no, supplier, ordered, usual, due, waited, expected, lines, note }
 *     billed_twice  { no, supplier, day, lines, total, wrong, note }
 *     far_off, cost_off, invoiced_twice   { line: { item, no, day, qty, each, was, times, by }, wrong, note }
 *                   wrong: { day, name, href } when it was kept as wrong on that day, on that page, and isn't put right yet
 *
 *   months: the 12 calendar months to the files' last day, [{ m: "2026-06", n }], in dollars or in how many. The last says
 *   which day it runs to (to: 5) where the files stop inside it: five days of June are not a month they bought nothing.
 *   buyers: who bought the item in the year to that day, what each paid last and how many they took, less what they sent back. One on a price
 *   agreed with them says so: a new price isn't theirs to pay (lib/quote.js priceFor).
 *   before: what they charged at the old cost, and keep the price that keeps that margin now (lib/row_work.js keepsMargin)
 *   at: how many of the year's went to customers who pay what it sells at now, with no price agreed. Only they are in what a
 *   new price brings, so the owner can do the sum from the two figures on the page.
 *   note: { subject, body }. It goes to a customer or a supplier, so it says only what is known: a day somebody ordered, how often
 *   they do, or an item that may be a fee stays out of it until the owner says what the name it rests on is (lib/line_names.js).
 *   An address or a phone is only ever one the owner gave us (setup.accounts).
 *
 * Pure: no clock, no storage, no network. Server only.
 */
import { dayLong } from "./day_said.js";
import { dated, leftOf, owedBy } from "./past_due.js";
import { fold } from "./ontology.js";
import { nameSaid } from "./notes.js";
import { itemSaid } from "./attack.js";
import { businessHref } from "./owner_business.js";
import { ABOUT, unpaidNote } from "./gap_answers.js";
import { daysWait, nameWaits } from "./line_names.js";
import { keepsMargin } from "./row_work.js";
import { keptWrong } from "./wrongs.js";

const DAY = 86400000, YEAR = 365, USUAL = 3, BUYERS = 60;
const plus = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysTo = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const many = (n, one, more = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : more}`;
const cents = (n) => `$${Math.abs(n ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const middle = (xs) => [...xs].sort((a, b) => a - b)[(xs.length - 1) >> 1];
const idOf = (l) => fold(l.code ?? l.item);
const href = (thing, key) => businessHref({ thing, key });

/** Each of the 12 months to the last day, with what `rows` came to in it. */
function monthsTo(asOf, rows) {
  const by = new Map(), [y, m] = asOf.split("-").map(Number);
  for (const [day, n] of rows) by.set(day.slice(0, 7), (by.get(day.slice(0, 7)) ?? 0) + n);
  return Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(y, m - 12 + i, 1)).toISOString().slice(0, 7)).map((k) => ({ m: k, n: Math.round(by.get(k) ?? 0), ...(k === asOf.slice(0, 7) && plus(asOf, 1).slice(0, 7) === k ? { to: +asOf.slice(8, 10) } : {}) }));
}
const byWho = new WeakMap();
/** A customer's lines, sorted out once for a map: a list may have forty of them. */
function linesOf(ont, key) {
  if (!byWho.has(ont)) byWho.set(ont, Map.groupBy(ont.things("order_line").filter((l) => l.account), (l) => ont.same("customer", l.account)));
  return byWho.get(ont).get(key) ?? [];
}

/** How a note opens: who it is from. With no name kept it is the business that writes, and with neither it only says hello. */
const hello = (person, business) => (person && business ? `Hi, it's ${person} at ${business}.` : person || business ? `Hi, it's ${person || business}.` : "Hi,");

/** How to reach a customer, where the owner has told us; nothing otherwise. */
function reach(setup, key) {
  const a = (Array.isArray(setup?.accounts) ? setup.accounts : []).find((x) => fold(x?.name) === key), email = String(a?.email ?? "").trim(), phone = String(a?.phone ?? "").trim();
  return { to: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null, phone: phone || null };
}
/** What they said the last time they were asked about the same thing. */
function lastSaid(ont, kind, key, item = null) {
  const a = ont.things("answer").filter((x) => ont.same("customer", x.account) === key && x.about === ABOUT[kind] && (!item || idOf(x) === item)).at(-1);
  return a ? { said: a.said, day: a.date } : null;
}

const WORK = {
  quiet(g, { inputs, ont, person, business, now }) {
    const c = ont.get("customer", g.on.key), lines = linesOf(ont, g.on.key).filter((l) => l.qty > 0), days = Map.groupBy(lines, idOf);
    const often = [...days.entries()].map(([k, ls]) => ({ k, times: new Set(ls.map((l) => l.date)).size, last: ls.at(-1), qty: middle(ls.map((l) => l.qty)) })).filter((x) => x.times > 1 && !nameWaits(ont, x.k)).sort((a, b) => b.times - a.times || b.last.amount_usd - a.last.amount_usd).slice(0, USUAL);
    // a friendly note that left out what they owe would read as if it were settled
    const { late, used } = owedBy(ont, g.on.key), off = (v) => (v ? ` after your credit of ${cents(v)}` : ""), owes = late.length ? `\n\n${late.length === 1 ? `Invoice ${late[0].order ?? `of ${dayLong(late[0].date, now)}`}, ${cents(leftOf(late[0]))}${off(late[0]._off)}, is` : `${late.length} invoices, ${cents(late.reduce((t, o) => t + leftOf(o), 0))} in all${off(used)}, are`} ${dated(late) ? "past due" : "still unpaid"} too. When can we expect ${late.length === 1 ? "it" : "them"}?` : "";
    return { ...(owes ? { owes } : {}), months: monthsTo(ont.asOf, ont.linked(c, "places", { back: true }).map((o) => [o.date, o.total_usd ?? 0])), usual: often.map((x) => ({ name: x.last.item, qty: x.qty, href: href("item", x.k) })),
      note: { subject: "Your next order", body: `${hello(person, business)}${c.last_order && !daysWait(ont, g.on.key) ? ` Your last order was ${dayLong(c.last_order, now)}${c.usual_gap_days ? `, and we usually see one about every ${many(c.usual_gap_days, "day")}` : ""}.` : ""}\n\nHave I missed something on our end? If you're running low, I can have your usual ready to go.${owes}` },
      ...reach(inputs.setup, g.on.key), last: lastSaid(ont, "quiet", g.on.key) };
  },
  /** From a list of their own, with nothing wrong that Today knows of: what they buy, and a note to start from. */
  talk(g, ctx) {
    const w = WORK.quiet(g, ctx), c = ctx.ont.get("customer", g.on.key);
    return { ...w, last: lastSaid(ctx.ont, "talk", g.on.key), note: { subject: ctx.business ? `From ${ctx.business}` : "A quick question", body: `${hello(ctx.person, ctx.business)}${c.last_order && !daysWait(ctx.ont, g.on.key) ? ` Thanks for your order of ${dayLong(c.last_order, ctx.now)}.` : ""}\n\nIs there anything you need from us right now?${w.owes ?? ""}` } };
  },
  /** A supplier, or an item that comes from one: what was bought from them, and a note asking. */
  supply(g, { ont, person, business, now }) {
    const k = g.keys?.[0] ?? null, item = k && ont.get("item", k), bills = ont.things("supplier_bill").filter((b) => ont.same("supplier", b.supplier) === g.on.key && !b.credit && b.date <= ont.asOf && (!item || idOf(b) === k));
    const buys = [...Map.groupBy(bills, idOf).entries()].map(([id, bs]) => ({ key: id, name: bs.at(-1).item, href: href("item", id), qty: bs.at(-1).qty, day: bs.reduce((d, b) => (b.date > d ? b.date : d), ""), cost: bs.at(-1).unit_cost_usd, spent: bs.reduce((t, b) => t + (b.amount_usd ?? 0), 0) })).sort((a, b) => b.spent - a.spent).slice(0, USUAL);
    const said = item && itemSaid(ont.things("supplier_bill").map((b) => ({ what: b.item })).filter((x) => x.what))(item._title), last = buys[0];
    return { months: monthsTo(ont.asOf, bills.map((b) => [b.date, b.amount_usd ?? 0])), buys: buys.map(({ spent: _s, ...b }) => b), item: item ? { name: item._title, on_hand: ont.things("stock").find((s) => idOf(s) === k)?.on_hand ?? null } : null,
      note: { subject: item ? item._title : business ? `From ${business}` : "A quick question", body: item ? `${hello(person, business)} We need more ${said}.${last?.qty ? ` We last bought ${last.qty.toLocaleString("en-US")} from you on ${dayLong(last.day, now)}.` : ""}\n\nHow many can you send, at what price, and on what day?` : `${hello(person, business)}\n\nCan you send me where our open orders stand, and the day each one is due here?` }, to: null, phone: null, last: null };
  },
  unpaid(g, { inputs, ont, person, business, now }) {
    const c = ont.get("customer", g.on.key), owed = owedBy(ont, g.on.key), said = (o) => ({ key: o._key, no: o.order ?? null, day: o.date, due: o.due ?? null, late: o.due ? Math.max(0, daysTo(o.due, ont.asOf)) : null, days: Math.max(0, daysTo(o.date, ont.asOf)), usd: leftOf(o), ...(o._off ? { off: o._off } : {}), href: href("order", o._key) });
    if (!owed.late.length) return null;
    return { usual: g.usual ?? c?.days_to_pay ?? null, now, files_to: ont.asOf, invoices: owed.late.map(said), later: owed.later.map(said), note: { subject: `Your open invoices${business ? ` with ${business}` : ""}`, open: hello(person, business), close: "Is anything holding them up on our side?" }, ...reach(inputs.setup, g.on.key), last: lastSaid(ont, "unpaid", g.on.key) };
  },
  dropped(g, { inputs, ont, person, business, now }) {
    const k = g.keys?.[0], item = ont.get("item", k), mine = linesOf(ont, g.on.key).filter((l) => idOf(l) === k && l.qty > 0);
    if (!item || !mine.length) return null;
    const last = mine.reduce((a, b) => (b.date >= a.date ? b : a)), said = itemSaid(ont.things("order_line").map((l) => ({ what: l.item })))(item._title);
    return { item: item._title, key: k, href: href("item", k), months: monthsTo(ont.asOf, mine.map((l) => [l.date, l.qty])), price: last.unit_price_usd ?? null, priced: last.date, cost: item.last_cost_usd ?? null,
      note: nameWaits(ont, k) ? { subject: business ? `From ${business}` : "A quick question", body: `${hello(person, business)}\n\nIs there anything you need from us right now?` } : { subject: item._title, body: `${hello(person, business)} You used to get your ${said} from us${g.pic ? ` about every ${g.pic[0][1]}` : ""}, and I haven't seen an order for them since ${dayLong(last.date, now)}.\n\nDid something change? If it's the price, let me take another look.` },
      ...reach(inputs.setup, g.on.key), last: lastSaid(ont, "dropped", g.on.key, k) };
  },
  cost_up(g, { ont }) {
    const from = plus(ont.asOf, -YEAR), agreed = new Set(ont.things("agreed_price").filter((p) => p.from <= ont.asOf && (!p.to || p.to >= ont.asOf)).map((p) => `${ont.same("customer", p.account)}|${idOf(p)}`));
    return { items: (g.rows ?? []).map((r) => {
      const [name, , was, cost, sell] = r.values, x = ont.get("item", r.key), year = ont.linked(x, "line_item", { back: true }).filter((l) => l.account && l.date > from), by = Map.groupBy(year.filter((l) => l.qty > 0 && l.unit_price_usd > 0), (l) => ont.same("customer", l.account));
      // what they sent back is not what they took: the same count as what the rise costs in a year (lib/tool_recipes.js sold_in_a_year)
      const sent = Map.groupBy(year.filter((l) => l.qty < 0), (l) => ont.same("customer", l.account));
      const buyers = [...by.entries()].map(([k, ls]) => ({ key: k, name: ls.at(-1).account, href: href("customer", k), pays: ls.reduce((a, b) => (b.date >= a.date ? b : a)).unit_price_usd, qty: [...ls, ...(sent.get(k) ?? [])].reduce((t, l) => t + l.qty, 0), ...(agreed.has(`${k}|${r.key}`) ? { agreed: true } : {}) })).filter((b) => b.qty !== 0).sort((a, b) => b.qty * b.pays - a.qty * a.pays);
      const k = was ? keepsMargin(ont, x, was) : null;
      return { key: r.key, name, href: href("item", r.key), was, cost, sell, keep: k?.keep ?? null, before: k?.was ?? null, set: x?.list_price_usd ?? null, year: buyers.reduce((t, b) => t + b.qty, 0), at: buyers.filter((b) => !b.agreed && b.pays === sell).reduce((t, b) => t + b.qty, 0), many: buyers.length, buyers: buyers.slice(0, BUYERS) };
    }) };
  },
  not_arrived(g, { ont, person, business, now }) {
    const open = (g.keys ?? []).map((k) => ont.get("purchase_order", k)).filter(Boolean);
    if (!open.length) return null;
    const p = open[0], usual = g.pic?.[0]?.[2] ?? null, list = open.map((l) => ({ item: l.item ?? l.code, qty: l.to_come ?? l.qty, href: href("item", idOf(l)) })), no = p.po ?? null;
    return { no, supplier: nameSaid(p.supplier), ordered: p.ordered, usual, due: usual ? plus(p.ordered, usual) : null, waited: Math.max(0, daysTo(p.ordered, ont.asOf)), to: ont.asOf, expected: p.expected ?? null, lines: list,
      note: { subject: no ? `Our order ${no}` : `Our order of ${dayLong(p.ordered, now)}`, body: `${hello(person, business)} We ordered these from you on ${dayLong(p.ordered, now)}${no ? `, on ${no}` : ""}, and they haven't come:\n\n${list.map((l) => `${l.qty == null ? "" : `${l.qty.toLocaleString("en-US")} x `}${l.item}`).join("\n")}\n\nAre they still coming, and on what day?` } };
  },
  billed_twice(g, { ont, person, business, now }) {
    const r = g.odd, one = ont.get(r.thing, r.key);
    if (!one) return null;
    // every line there a second time, once each: the same bill, item, quantity and amount
    const all = ont.things("supplier_bill").filter((b) => b.date === r.date && ont.same("supplier", b.supplier) === r.who && (b.bill ?? null) === (one.bill ?? null) && !b.credit && (r.items ?? [r.item]).includes(idOf(b)));
    const twice = [...Map.groupBy(all, (b) => [idOf(b), b.qty, b.amount_usd].join("|")).values()].filter((x) => x.length > 1).map((x) => x[0]);
    const k = keptOn(g, ont);
    return { no: one.bill ?? null, supplier: nameSaid(one.supplier), day: r.before ?? r.date, again: r.date, no2: r.before_no ?? null, lines: twice.map((b) => ({ item: b.item, qty: b.qty, usd: b.amount_usd })), total: r.total ?? r.worth, ...k,
      note: { subject: one.bill ? `Your bill ${one.bill}` : "A bill we have twice", body: `${hello(person, business)} We have ${one.bill ? `your bill ${one.bill}` : "the same bill from you"} twice, ${(r.before ?? r.date) === r.date ? `both dated ${dayLong(r.date, now)}` : `from ${dayLong(r.before, now)} and ${dayLong(r.date, now)}`}:\n\n${twice.map((b) => `${b.qty == null ? "" : `${b.qty.toLocaleString("en-US")} x `}${b.item}: ${cents(b.amount_usd)}`).join("\n")}\n\n${k.wrong ? "We had one delivery, so we'll pay it once. Can you take the second one off, or send a credit for it?" : "Did you mean to send it twice? If it's one delivery, please take the second one off, or send a credit for it."}` } };
  },
};
/** What was kept about a bill or an invoice that is wrong, still to be put right. */
const keptOn = (g, ont) => { const c = keptWrong(ont, g.odd, g.worth); return c && !c.fixed ? { wrong: { day: c.date, name: g.on.title, href: businessHref({ thing: g.on.thing, key: g.on.key }) } } : {}; };
const line = (g, { ont, person, business, now }) => { const r = g.odd, no = r?.no, was = r?.what === "price" && r.was; return r && { ...keptOn(g, ont), ...(r.of === "supplier" && was ? { note: { subject: no ? `Your bill ${no}` : `Your bill of ${dayLong(r.date, now)}`, body: `${hello(person, business)} On ${no ? `your bill ${no}` : `your bill of ${dayLong(r.date, now)}`} we were charged ${cents(r.unit ?? r.each)} each for ${r.title}. We usually pay you ${cents(was)}.\n\nIs that right? If not, can you send us a credit for the difference?` } } : {}), line: { what: r.what, item: r.title, no: r.no ?? null, day: r.date, qty: r.qty, each: r.unit ?? r.each, was: r.was ?? null, usual: r.usual_qty ?? null, times: r.times ?? null, own: Boolean(r.self), total: r.amount ?? null } }; };

export function workOf(g, given) {
  // a day in another year is said with its year: read against today where that is known
  const ctx = { ...given, now: given.ont.day ?? given.ont.asOf };
  const w = Object.hasOwn(WORK, g.kind) ? WORK[g.kind](g, ctx) : g.odd ? line(g, ctx) : null;
  return w ? { ...w, ...(g.kind === "unpaid" ? { note: { ...w.note, body: unpaidNote(w, w.invoices) } } : {}) } : null;
}
