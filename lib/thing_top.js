/**
 * The top of one thing's page (docs/build/ONTOLOGY.md, "In the owner app"): what an owner needs in the ten seconds
 * after the phone rings, read from their own files before the full properties and lines further down.
 *
 *   thingTop(whole, ont, kind, key, { href, contact, told })   the facts and tables, or "" for a kind with no top of its own
 *     customer   what they owe, when they last ordered, what they buy at the price they pay now, what was agreed, quoted or promised
 *     item       its price and cost now and what is left between, who buys it, what it has cost, who supplies it, what is on hand and still to arrive
 *     supplier   what is bought from it, how long it takes, what is still to arrive
 *     order      its lines with their prices, and whether it is paid
 *     told is what was noted about it (lib/owner_business.js), drawn right under the facts
 *   custom(...)  what is usual for a run of days. Nothing drawn here reads it
 * It says what the files hold and judges nothing by it: no customer is late or gone, and no price or cost is said to have moved (docs/build/GAPS.md).
 *
 * whole is the business's map as it is, so a credit is still known for one, and ont is the map as this person may see it
 * (lib/access.js): a figure held back from them is never drawn, and nothing here is put in an order that would tell it.
 * Anything the files do not say is left out rather than shown empty. Pure: no clock (days are counted to the last day in
 * the files, and the page says so), no storage, no network.
 */
import { besideSaid } from "./ontology_page.js";
import { offSaid } from "./orders.js";
import { doubtNotes, namesForm, namesOn, notesHtml } from "./line_names.js";
import { isCovered, leftOf, openPapers, unpaidAt } from "./past_due.js";
import { itemHabit } from "./rhythm.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const DAY = 86400000;
const dayNo = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY);
const between = (a, b) => dayNo(b) - dayNo(a);
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const num = (x) => Number(x).toLocaleString("en-US", { maximumFractionDigits: 2 });
const n = (k, one, many = `${one}s`) => `${num(k)} ${k === 1 ? one : many}`;
/** A price may be part of a cent; a total never is. */
const cash = (x, most = 2) => `${x < 0 ? "-" : ""}$${Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: most })}`;
const each = (x) => cash(x, 4);
const whole$ = (x) => `${x < 0 ? "-" : ""}$${Math.round(Math.abs(x)).toLocaleString("en-US")}`;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
const newest = (field) => (a, b) => (a[field] < b[field] ? 1 : a[field] > b[field] ? -1 : 0);

/** How many rows a table opens with, the rest one press away; and the most it holds at all. */
const FIRST = 8, MOST = 60;
const YEAR = 365;
/** Stopped: bought on 3 days or more, then nothing for over twice their middle wait and at least 45 days, and longer than ever where the waits aren't steady. */
const STOP = { times: 3, waits: 2, least: 45 };

/**
 * The days something was bought, as a habit: how often, how long since, and whether it has stopped. papers: the invoice or bill each was
 * on, since two sizes on one invoice are bought once and two invoices in a day are bought twice. No screen says it (docs/build/GAPS.md).
 */
export function custom(dates, asOf, papers = dates) {
  const days = [...new Set(dates)].sort(), gaps = days.slice(1).map((d, i) => between(days[i], d));
  const { mid, usual, longest } = itemHabit(days.length >= STOP.times ? gaps : []), since = between(days.at(-1), asOf);
  return { times: new Set(papers).size, last: days.at(-1), usual, since, stopped: mid != null && since > Math.max(STOP.least, STOP.waits * mid, usual == null ? longest : 0) };
}
// ── drawing ──
const link = (href, to, words) => `<a href="${esc(href(to))}">${esc(words)}</a>`;
/** One fact: its name, the answer in large, and the sentence that makes it mean something. */
const fact = (label, big, note = "") => (big ? `<div class="tt-f"><dt>${esc(label)}</dt><dd><b>${big}</b>${note ? `<span>${note}</span>` : ""}</dd></div>` : "");
const facts = (list) => { const f = list.filter(Boolean); return f.length ? `<dl class="ws-card tt-facts">${f.join("")}</dl>` : ""; };
/** cols: [heading, number?]; a column nobody's row fills is left out, so nothing empty is shown. */
function table(cols, rows) {
  const keep = cols.map((_, i) => rows.some((r) => r[i]));
  const cls = (i) => (cols[i][1] ? ' class="ws-num"' : "");
  return `<table class="ws-table"><thead><tr>${cols.map((c, i) => (keep[i] ? `<th scope="col"${cls(i)}>${esc(c[0])}</th>` : "")).join("")}</tr></thead><tbody>`
    + `${rows.map((r) => `<tr>${r.map((c, i) => (!keep[i] ? "" : i === 0 ? `<th scope="row">${c}</th>` : `<td${cls(i)} data-l="${esc(cols[i][0])}">${c}</td>`)).join("")}</tr>`).join("")}</tbody></table>`;
}
function card(id, title, cols, rows, { why = "", first = FIRST } = {}) {
  if (!rows.length) return "";
  const rest = rows.slice(first, MOST);
  return `<section class="ws-card tt-c" data-top="${id}"><header class="ws-card-h"><h2 class="ws-label">${esc(title)} <span class="om-count">${num(rows.length)}</span></h2></header>`
    + `<div class="ws-scroll">${table(cols, rows.slice(0, first))}</div>`
    + (rest.length ? `<details class="tt-more"><summary>${rows.length > MOST ? `The next ${rest.length} of ${num(rows.length - first)} more` : `${num(rest.length)} more`}</summary><div class="ws-scroll">${table(cols, rest)}</div></details>` : "")
    + (why ? `<p class="ob-why tt-why">${esc(why)}</p>` : "") + "</section>";
}
const small = (words) => (words ? `<small>${esc(words)}</small>` : "");
/** What a bill with nothing bought on it is for: "Freight", or "Freight and 1 more". */
const forSaid = (o) => { const [one = "a charge", ...more] = o._for ?? []; return `${one}${more.length ? ` and ${more.length} more` : ""}`; };
const smallHtml = (html) => `<small>${html}</small>`;

// ── reading ──
/** May this person see this figure? A thing's own row matters too: some counts are dollars for one item only. */
const seer = (ont) => (kind, prop = null, x = null) => !ont.hides?.(kind, prop, x);
const isSale = (l) => !(l.qty < 0) && !(l.amount_usd < 0);
/** How many they take: the middle one, a whole number where every count is one. */
const takes = (ls) => { const qs = ls.map((l) => l.qty).filter((q) => q > 0), m = median(qs); return m != null && qs.every(Number.isInteger) ? Math.round(m) : m; };
/** The last year's worth of a list, by its date. */
const lately = (list, asOf, field = "date") => list.filter((x) => x[field] && between(x[field], asOf) < YEAR && x[field] <= asOf);
const groupBy = (list, of) => { const m = new Map(); for (const x of list) { const k = of(x); if (k != null) (m.get(k) ?? m.set(k, []).get(k)).push(x); } return m; };
/**
 * What is paid for one item, newest last, a run for each price: { each, from, to, lines }.
 */
function priceRun(lines, field) {
  const rows = lines.filter((l) => l[field] > 0 && isSale(l)).sort((a, b) => (a.date === b.date ? (a._cite?.lines?.[0] ?? 0) - (b._cite?.lines?.[0] ?? 0) : a.date < b.date ? -1 : 1));
  const runs = [];
  for (const l of rows) { if (runs.at(-1)?.each === l[field]) { runs.at(-1).to = l.date; runs.at(-1).lines.push(l); } else runs.push({ each: l[field], from: l.date, to: l.date, lines: [l] }); }
  return runs;
}
const itemKey = (whole, l, by) => whole.linked(l, by)[0]?._key ?? null;
/** How many times something was bought, and the last: two sizes on one invoice are once. */
const timesOf = (ls, paper) => ({ times: new Set(ls.map((l) => l[paper] ?? l.date)).size, last: ls.reduce((m, l) => (l.date > m ? l.date : m), "") });
const asOfSaid = (whole, which) => `<p class="ob-why tt-asof">${esc(`Read from your files through ${day(whole.asOf)}, their last day.${which ? ` ${which}` : ""}`)}</p>`;

function customerTop(whole, ont, x, { href, contact, told }) {
  const see = seer(ont), asOf = whole.asOf, to = (kind, key) => ({ thing: kind, key }), out = [], tiles = [];
  // one dated ahead of the files' last day (lib/last_day.js) is owed like any other, and no order they have placed yet
  const orders = whole.linked(x, "places"), placed = new Set(orders), beside = whole.linked(x, "places", { back: true }).filter((o) => !placed.has(o)), notes = beside.filter((o) => o._is === "credit"), fees = beside.filter((o) => o._is === "fee"), been = orders.filter((o) => !(o.date > asOf)), lines = been.flatMap((o) => whole.linked(o, "has_line"));
  const dollars = see("order", "total_usd");

  // what they owe, the oldest due first: bills for a fee or freight alone too, and the credits they have not used off it (lib/past_due.js)
  const papers = openPapers(whole, x), owed = papers.filter((o) => leftOf(o) > 0), credits = papers.filter((o) => leftOf(o) < 0);
  const sum = (xs) => xs.reduce((t, o) => t + (o.total_usd ?? 0), 0);
  if (x.open_usd != null) {
    const bits = owed.length ? [n(owed.length, "invoice")] : [];
    if (credits.length) bits.push(`${n(credits.length, "credit")} open`);
    // more in credits than in bills is money the owner holds for them, never a debt below nothing
    const theirs = dollars && see("customer", "open_usd") && x.open_usd < 0;
    if (theirs) tiles.push(fact("You owe them", esc(cash(-x.open_usd)), esc(`${n(credits.length, "credit")} not used yet${owed.length ? `, ${n(owed.length, "invoice")} taken off` : ""}.`)));
    else if (owed.length || credits.length) tiles.push(fact("Not paid yet", dollars && see("customer", "open_usd") ? esc(cash(x.open_usd)) : esc(owed.length ? n(owed.length, "invoice") : n(credits.length, "credit")), esc((dollars ? bits : bits.slice(owed.length ? 1 : 0)).join(", "))));
    else tiles.push(fact("Not paid yet", "Nothing", whole.waits ? `Every invoice through ${day(whole.asOf)} is marked paid. A file you sent isn't in yet.` : "Every invoice is marked paid."));
  }
  // when they last ordered
  const last = [...been].sort(newest("date"))[0];
  // a bill for freight or a fee alone sent since: owed, and why it isn't the last order
  const lone = fees.filter((o) => !(o.date > asOf) && o.date > (last?.date ?? "9999")).sort(newest("date"))[0], alone = lone ? ` Billed ${day(lone.date)} for ${forSaid(lone).replace(/^[A-Z](?=[a-z])/, (l) => l.toLowerCase())} alone, which is no order.` : "";
  if (last) {
    const since = between(last.date, asOf);
    // a line of a kind this person isn't shown is not named to them
    const open = x._open && !ont.hides?.(x._open.kind) ? ` ${x._open.one} ${x._open.title} of theirs is still open.` : "";
    tiles.push(fact("Last ordered", link(href, to("order", last._key), day(last.date)), esc(`${since ? `${n(since, "day")} before your files end, on your invoices.` : "The day your files end."}${open}${alone}`)));
  }
  else if (beside.length) tiles.push(fact("Last ordered", "Never", esc(`${[notes.length ? n(notes.length, "credit") : "", fees.length ? n(fees.length, "charge") : ""].filter(Boolean).join(", ")} and no order in your files${dollars ? `, ${cash(Math.abs(sum(beside)))} in all` : ""}.`)));
  if (dollars && see("customer", "spend_usd")) {
    const year = lately(orders, asOf), back = lately(beside, asOf), came = (p) => 100 * [...year, ...back].reduce((t, o) => t + (o[p] ?? 0), 0), off = offSaid(came("returned_usd"), came("credited_usd"));
    if (year.length) tiles.push(fact("Last 12 months", esc(whole$(sum(year) + sum(back))), esc(`${n(year.length, "order")}, usually about ${whole$(median(year.map((o) => o.total_usd)))} each${off ? `, ${off}` : ""}.`)));
  }
  if (x.days_to_pay != null) tiles.push(fact("Pays in", esc(n(x.days_to_pay, "day")), esc("On the invoices they paid last. ") + esc(x.terms_days != null ? (x.terms_days ? `Their terms are ${n(x.terms_days, "day")}.` : "Their terms are due on receipt.") : (() => { const t = median(orders.filter((o) => o.due).map((o) => between(o.date, o.due))); return t ? `Invoices are due in ${n(Math.round(t), "day")}.` : ""; })())));
  if (contact?.phone || contact?.email) tiles.push(fact("Reach them", esc(contact.phone || contact.email), contact.phone && contact.email ? esc(contact.email) : ""));
  out.push(facts(tiles), told);

  out.push(card("owed", "Not paid yet", [["Invoice"], ["Sent"], ["Due"], ["Amount", 1], ["Where it stands"]], [...owed.sort((a, b) => ((a.due ?? a.date) < (b.due ?? b.date) ? -1 : 1)), ...credits].map((o) => [
    `${link(href, to("order", o._key), o.order)}${small(o._is === "fee" ? forSaid(o) : "")}`, esc(day(o.date)), o.due ? esc(day(o.due)) : "", dollars && o.total_usd != null ? `${esc(cash(leftOf(o)))}${leftOf(o) !== o.total_usd ? small(`of ${cash(o.total_usd)}`) : ""}` : "",
    credits.includes(o) ? "A credit you owe them" : isCovered(o, whole) ? "Covered by the credits you owe them" : o.date > asOf ? "Dated ahead: check the day on it" : ""]) ));

  // what they buy: by how often, never by dollars
  const prices = see("order_line", "unit_price_usd"), agreed = whole.linked(x, "agreed").filter((a) => a.from <= asOf ? !a.to || a.to >= asOf : true).sort(newest("from")), said = new Set();
  const things = [...groupBy(lines.filter(isSale), (l) => itemKey(whole, l, "line_item"))].map(([key, ls]) => {
    const c = timesOf(ls, "order"), runs = prices ? priceRun(ls, "unit_price_usd") : [], qty = takes(ls);
    const deal = prices ? agreed.find((a) => itemKey(whole, a, "agreed_item") === key) : null;
    return { key, name: ls.reduce((a, l) => (l.date >= a.date ? l : a)).item, c, runs, qty, deal };
  }).sort((a, b) => b.c.times - a.c.times || (a.c.last < b.c.last ? 1 : -1) || String(a.name).localeCompare(String(b.name)));
  const now = (t) => { const p = t.runs.at(-1); if (!p) return ""; if (t.deal && t.deal.unit_price_usd !== p.each) { said.add(t.deal._key); return `${esc(each(p.each))}${smallHtml(link(href, to("agreed_price", t.deal._key), `agreed ${each(t.deal.unit_price_usd)} from ${day(t.deal.from)}`))}`; } if (t.deal) said.add(t.deal._key); return `${esc(each(p.each))}${t.deal ? smallHtml(link(href, to("agreed_price", t.deal._key), "as agreed")) : ""}`; };
  const row = (t) => [link(href, to("item", t.key), t.name), now(t), t.qty != null ? esc(num(t.qty)) : "", esc(num(t.c.times)), esc(day(t.c.last))];
  const cols = [["Item"], [prices ? "Price now" : "", 1], ["Usually takes", 1], ["Times bought", 1], ["Last bought"]];
  out.push(card("buys", "What they buy", cols, things.map(row)));
  // what they said when they were asked, the newest first (lib/ontology.js heard_from)
  out.push(card("said", "What they told you", [["They said"], ["About"], ["When"], ["Look again"]], [...whole.linked(x, "told_you")].reverse().sort(newest("date")).map((a) => [
    link(href, to("answer", a._key), a.said), esc(a.item ?? { "an order": "Their next order", paying: "Paying you" }[a.about] ?? ""), a.date ? esc(day(a.date)) : "", a.until ? esc(day(a.until)) : ""])));
  out.push(wrongOn(whole, x, "invoice_wrong", "Invoices to put right", "Invoice", { href, see }));

  // what was said to them and still stands
  const promised = [];
  if (see("quote")) for (const q of [...whole.linked(x, "quoted")].filter((q) => q.status == null || q.status === "open").sort(newest("date"))) promised.push([link(href, to("quote", q._key), `Quote ${q.quote}`), esc(q.what ?? q.item ?? ""), see("quote", "total_usd") && q.total_usd != null ? esc(cash(q.total_usd)) : "", esc(`Given ${day(q.date)}, still open`)]);
  if (see("job")) for (const j of [...whole.linked(x, "commissioned")].filter((j) => !j.done && j.status !== "done").sort((a, b) => (a.due < b.due ? -1 : 1))) promised.push([link(href, to("job", j._key), `Job ${j.job}`), esc([j.qty != null ? num(j.qty) : "", j.what ?? j.item ?? ""].filter(Boolean).join(" ")), see("job", "price_usd") && j.price_usd != null ? esc(cash(j.price_usd)) : "", esc(j.due ? `Due ${day(j.due)}` : "Open")]);
  // an agreed price already said beside the item is not said twice
  if (see("agreed_price")) for (const a of agreed.filter((y) => !said.has(y._key))) promised.push([link(href, to("agreed_price", a._key), "Agreed price"), esc(a.item), esc(each(a.unit_price_usd)), esc(`From ${day(a.from)}${a.to ? ` to ${day(a.to)}` : ""}`)]);
  out.push(card("promised", "Promised to them", [["What"], ["For"], ["Amount", 1], ["Where it stands"]], promised));
  return out.join("") + asOfSaid(whole);
}

function itemTop(whole, ont, x, { href, told }) {
  const see = seer(ont), asOf = whole.asOf, to = (kind, key) => ({ thing: kind, key }), out = [], tiles = [];
  const prices = see("order_line", "unit_price_usd"), costs = see("supplier_bill", "unit_cost_usd");
  const lines = whole.linked(x, "line_item").filter((l) => isSale(l) && !(l.date > asOf)), bills = whole.linked(x, "bill_item").filter((b) => !b.credit && isSale(b));
  const people = [...groupBy(lines, (l) => whole.same("customer", l.account))].map(([key, ls]) => {
    const orders = whole.get("customer", key), c = timesOf(ls, "order");
    return { key: orders?._key ?? key, name: ls.at(-1).account, c, runs: priceRun(ls, "unit_price_usd"), qty: takes(ls), units: ls };
  }).sort((a, b) => b.c.times - a.c.times || (a.c.last < b.c.last ? 1 : -1) || String(a.name).localeCompare(String(b.name)));
  const paid = priceRun(bills, "unit_cost_usd"), cost = paid.at(-1) ?? null, costNow = cost?.each ?? null;
  const active = people.filter((p) => between(p.c.last, asOf) < YEAR);
  const now = active.map((p) => p.runs.at(-1)?.each).filter((v) => v > 0).sort((a, b) => a - b);

  if (prices && now.length) tiles.push(fact("Price now", esc(now[0] === now.at(-1) ? each(now[0]) : `${each(now[0])} to ${each(now.at(-1))}`), esc(now[0] === now.at(-1) ? `What ${now.length === 1 ? "the 1 customer who buys it pays" : `all ${num(now.length)} customers who buy it pay`}.` : `What ${num(now.length)} customers last paid, ${each(median(now))} in the middle.`)));
  if (prices && x.list_price_usd != null) tiles.push(fact("Your price", esc(each(x.list_price_usd)), esc(`${x._ai?.includes("list_price_usd") ? "Your AI gave it, with your yes. " : ""}Set ${x._edited?.list_price_usd ? day(x._edited.list_price_usd) : "in Hubris"}. A quote fills it in for whoever paid less before.`)));
  const from = cost?.lines.at(-1);
  if (costs && cost) tiles.push(fact("Your cost", from ? link(href, to("supplier_bill", from._key), each(costNow)) : esc(each(costNow)), esc(from?.supplier ? `From ${from.supplier}, billed ${day(cost.to)}` : `Billed ${day(cost.to)}`)));
  // a box's price is not the price of one: until somebody says how many are in it, there is no cost to show
  if (costs && x.cost_open) tiles.push(fact("Your cost", "Not known yet", "Their bills may count it by the box. Say how many are in one, below, and what one costs shows here."));
  if (prices && costs && costNow != null && now.length) {
    const left = now.map((p) => ((p - costNow) / p) * 100), low = Math.min(...left), high = Math.max(...left);
    tiles.push(fact("You keep", esc(Math.round(low) === Math.round(high) ? `${Math.round(low)}%` : `${Math.round(low)}% to ${Math.round(high)}%`), esc(`${each(now[0] - costNow)}${now[0] === now.at(-1) ? "" : ` to ${each(now.at(-1) - costNow)}`} on each one, over what it costs you.`)));
  }
  const inYear = lately(lines, asOf), back = lately(whole.linked(x, "return_item"), asOf).reduce((t, r) => t + (r.qty ?? 0), 0), units = inYear.every((l) => l.qty != null) ? inYear.reduce((t, l) => t + l.qty, 0) - back : null;
  if (inYear.length) tiles.push(fact("Sold, last 12 months", esc(units != null ? num(units) : n(inYear.length, "line")), esc(`To ${n(new Set(inYear.map((l) => whole.same("customer", l.account))).size, "customer")}${units != null && back ? `, after ${num(back)} returned` : ""}.`)));
  // freight, a fee or money off is no goods: what it came to, on how many bills, and what Hubris can't tell from the files
  if (x.charge && !lines.length) {
    const ls = lately(whole.linked(x, "line_item", { back: true }), asOf), off = ls.reduce((t, l) => t + (l.amount_usd ?? 0), 0) < 0, on = n(new Set(ls.map((l) => `${l.account}|${l.order ?? l.date}`)).size, "bill"), who = n(new Set(ls.map((l) => whole.same("customer", l.account))).size, "customer");
    const sum = see("order_line", "amount_usd") && see("item", "sales_usd") ? cash(Math.abs(ls.reduce((t, l) => t + (l.amount_usd ?? 0), 0))) : on;
    if (ls.length) tiles.push(fact(off ? "Taken off, last 12 months" : "Charged, last 12 months", esc(sum), esc(`${sum === on ? "For" : `On ${on}, for`} ${who}. ${off ? "It comes off your sales." : "It counts in your sales, not among what you sell."}`)));
  }
  const stock = whole.linked(x, "stocked")[0], pos = whole.linked(x, "po_item").filter((p) => p.open === true).sort((a, b) => (a.ordered < b.ordered ? -1 : 1));
  if (stock?.on_hand != null && see("stock", "on_hand", stock)) {
    const left = stock.days_left != null && see("stock", "days_left", stock) ? `About ${n(Math.round(stock.days_left), "day")} at its pace.` : "";
    tiles.push(fact("On hand", link(href, to("stock", stock._key), num(stock.on_hand)), esc(`${left}${stock.counted_on ? ` Counted ${day(stock.counted_on)}.` : ""}`.trim())));
  }
  out.push(facts(tiles), told);

  const keeps = (p) => (prices && costs && costNow != null && p.runs.length ? esc(`${Math.round(((p.runs.at(-1).each - costNow) / p.runs.at(-1).each) * 100)}%`) : "");
  const row = (p) => [link(href, to("customer", p.key), p.name), prices && p.runs.length ? `${esc(each(p.runs.at(-1).each))}` : "", keeps(p), p.qty != null ? esc(num(p.qty)) : "", esc(num(p.c.times)), esc(day(p.c.last))];
  const cols = (price) => [["Customer"], [price, 1], ["You keep", 1], ["Usually takes", 1], ["Times bought", 1], ["Last bought"]];
  out.push(active.length ? card("buyers", "Who buys it", cols("Price now"), active.map(row)) : card("bought", "Who has bought it", cols("Last price"), people.map(row)));

  // each cost it has had, beside what customers were paying while it held
  if (costs) {
    const sold = lines.filter((l) => l.unit_price_usd > 0);
    const history = paid.map((r, i) => { const end = paid[i + 1]?.from ?? null, then = prices ? median(sold.filter((l) => l.date >= r.from && (!end || l.date < end)).map((l) => l.unit_price_usd)) : null;
      return [link(href, to("supplier_bill", r.lines[0]._key), day(r.from)), esc(each(r.each)), then ? esc(each(then)) : "", then ? esc(`${Math.round(((then - r.each) / then) * 100)}%`) : ""]; }).reverse();
    if (history.length > 1) out.push(card("costs", "What it has cost you", [["From"], ["Your cost", 1], ["Middle price then", 1], ["You kept", 1]], history));
    const sellers = [...groupBy(bills, (b) => (b.supplier ? whole.same("supplier", b.supplier) : null))].map(([key, bs]) => { const s = whole.get("supplier", key), runs = priceRun(bs, "unit_cost_usd"), last = bs.map((b) => b.date).sort().at(-1); return { s, key, last, runs, name: s?.supplier ?? bs[0].supplier }; }).sort((a, b) => (a.last < b.last ? 1 : -1));
    out.push(card("suppliers", "Who supplies it", [["Supplier"], ["Last cost", 1], ["Last billed"], ["Usually arrives in"]], sellers.map((v) => [link(href, to("supplier", v.s?._key ?? v.key), v.name), v.runs.length ? esc(each(v.runs.at(-1).each)) : "", esc(day(v.last)), v.s?.lead_days != null ? esc(n(v.s.lead_days, "day")) : ""])));
  }
  if ((!costs || !bills.length) && x.supplier) { const s = whole.linked(x, "bought_from")[0]; if (s) out.push(card("suppliers", "Who supplies it", [["Supplier"], ["Usually arrives in"]], [[link(href, to("supplier", s._key), s.supplier), s.lead_days != null ? esc(n(s.lead_days, "day")) : ""]])); }
  out.push(arriving(whole, pos, { href, item: false }));
  const made = whole.linked(x, "made_of");
  if (see("material")) out.push(card("made", "What it is made of", [["Material"], ["In each one", 1]], made.map((m) => [link(href, to("material", m._key), m.item), esc(num(m.qty_per))])));
  return out.join("") + asOfSaid(whole);
}

/** An order is waited for to the real day, not to the last invoice. */
const dayNow = (whole) => (whole.day > whole.asOf ? whole.day : whole.asOf);
/** Purchase order lines still to arrive, the first ordered first, and the day they were given for each. */
function arriving(whole, pos, { href, item }) {
  return card("arriving", "Still to arrive", [["Purchase order"], [item ? "Item" : "Supplier"], ["Ordered", 1], ["On"], ["Expected"]], pos.map((p) => {
    const s = whole.linked(p, "ordered_from")[0];
    return [link(href, { thing: "purchase_order", key: p._key }, p.po ?? "Order"), item ? link(href, { thing: "item", key: itemKey(whole, p, "po_item") ?? "" }, p.item ?? p.code) : s ? link(href, { thing: "supplier", key: s._key }, s.supplier) : "", p.qty != null ? esc(num(p.to_come ?? p.qty)) : "", esc(day(p.ordered)),
      p.expected ? esc(day(p.expected)) : ""];
  }));
}

/** The bills or invoices of theirs that are wrong, the ones still to be put right first (lib/ontology.js dispute_bill, fix_invoice). */
function wrongOn(whole, x, link1, title, paper, { href, see }) {
  const money = see("correction", "amount_usd"), list = [...whole.linked(x, link1)].reverse().sort((a, b) => (Boolean(a.fixed) - Boolean(b.fixed)) || (a.date < b.date ? 1 : -1));
  return card("wrong", title, [[paper], ["What is wrong"], ...(money ? [["Should be", 1], ["Off by", 1]] : []), ["Where it stands"]], list.map((c) => [link(href, { thing: "correction", key: c._key }, c.paper ?? paper), `${esc(c.wrong.replace(/^./, (l) => l.toUpperCase()))}${c.item ? small(c.item) : ""}`,
    ...(money ? [c.should_be_usd != null ? esc(each(c.should_be_usd)) : "", c.amount_usd != null ? esc(cash(c.amount_usd)) : ""] : []), c.fixed ? esc(`Put right ${day(c.fixed)}`) : `<b>Not yet</b>${c.until ? small(`look again ${day(c.until)}`) : ""}`]));
}
function supplierTop(whole, ont, x, { href, told }) {
  const see = seer(ont), asOf = whole.asOf, to = (kind, key) => ({ thing: kind, key }), out = [], tiles = [], costs = see("supplier_bill", "unit_cost_usd");
  const bills = whole.linked(x, "sent");
  const pos = whole.linked(x, "ordered_from").filter((p) => p.open === true).sort((a, b) => (a.ordered < b.ordered ? -1 : 1));
  const things = costs ? [...groupBy(bills.filter((b) => !b.credit && isSale(b)), (b) => itemKey(whole, b, "bill_item"))].map(([key, bs]) => {
    const runs = priceRun(bs, "unit_cost_usd"), c = timesOf(bs, "bill");
    return { key, name: bs.reduce((a, b) => (b.date >= a.date ? b : a)).item, runs, c, qty: takes(bs) };
  }).sort((a, b) => b.c.times - a.c.times || String(a.name).localeCompare(String(b.name))) : [];
  if (costs) {
    const year = lately(bills, asOf), total = year.reduce((t, b) => t + (b.amount_usd ?? 0), 0);
    const billed = year.filter((b) => !b.credit), off = offSaid(0, -100 * year.filter((b) => b.credit).reduce((t, b) => t + (b.amount_usd ?? 0), 0));
    if (year.length) tiles.push(fact("Billed, last 12 months", esc(whole$(total)), esc(billed.length ? `${n(billed.length, "line")}, the last on ${day(billed.map((b) => b.date).sort().at(-1))}${off ? `, ${off}` : ""}.` : "A credit, and no bill.")));
  } else if (x.items) tiles.push(fact("You buy", esc(n(x.items, "item"))));
  if (x.lead_days != null) tiles.push(fact("Usually arrives in", esc(n(x.lead_days, "day")), "From the day you order."));
  if (pos.length) { const waited = Math.max(0, between(pos[0].ordered, dayNow(whole))); tiles.push(fact("Still to arrive", esc(n(pos.length, "line")), esc(`The oldest was ordered ${n(waited, "day")} ago.`))); }
  out.push(facts(tiles), told);
  out.push(wrongOn(whole, x, "bill_wrong", "Bills to put right", "Bill", { href, see }));
  out.push(arriving(whole, pos, { href, item: true }));
  out.push(card("buys", "What you buy from them", [["Item"], ["Cost now", 1], ["Usually order", 1], ["Times billed", 1], ["Last billed"]], things.map((t) => [link(href, to("item", t.key), t.name), t.runs.length ? `${esc(each(t.runs.at(-1).each))}` : "", t.qty != null ? esc(num(t.qty)) : "", esc(num(t.c.times)), esc(day(t.c.last))])));
  // without costs, or with no bill sent: what the files say comes from them
  if (!things.length) out.push(card("buys", "What you buy from them", [["Item"]], whole.linked(x, "bought_from").map((i) => [link(href, to("item", i._key), i.item)])));
  return out.join("") + asOfSaid(whole);
}

function orderTop(whole, ont, x, { href, told }) {
  const see = seer(ont), to = (kind, key) => ({ thing: kind, key }), dollars = see("order", "total_usd"), prices = see("order_line", "unit_price_usd"), off = offSaid(100 * (x.returned_usd ?? 0), 100 * (x.credited_usd ?? 0));
  // every line of the invoice: what came back on it, and what was free, with what was bought
  const sold = whole.linked(x, "has_line"), lines = [...whole.linked(x, "has_line", { back: true })].sort((a, b) => (a._cite?.lines?.[0] ?? 0) - (b._cite?.lines?.[0] ?? 0)), c = whole.linked(x, "places")[0], tiles = [];
  // the order lines are counted without its fees and what came back, so the count here says what it is made of
  const beside = besideSaid(lines.filter((l) => l._is)), made = beside && sold.length ? `${n(sold.length, "item")}${/ and /.test(beside) ? ", " : " and "}${beside}.` : "";
  if (c) tiles.push(fact("Customer", link(href, to("customer", c._key), c.account), esc(`Invoiced ${day(x.date)}.${x.date > whole.asOf ? " That day is still to come, so check it." : ""}`)));
  if (dollars && x.total_usd != null) tiles.push(fact("Total", esc(cash(x.total_usd)), esc(`${n(lines.length, "line")}${off ? `, ${off}` : ""}`)));
  if (x.paid) tiles.push(fact("Paid", esc(day(x.paid)), esc(`${n(between(x.date, x.paid), "day")} after it was sent.`)));
  else if (x.open === true && leftOf(x) < 0) tiles.push(fact("Not used yet", esc(cash(-leftOf(x))), "A credit you owe them."));
  else if (x.open === true) tiles.push(fact("Not paid", esc(isCovered(x, whole) ? "Covered by the credits you owe them" : x.due ? `Due ${day(x.due)}` : x.date > whole.asOf ? `Dated ${day(x.date)}` : `Sent ${n(between(x.date, whole.asOf), "day")} ago`), esc(`${unpaidAt(x, whole, day).replace(/^a/, "A")}.`)));
  if (x.paid_ahead) tiles.push(fact("Paid day in doubt", esc(day(x.paid_ahead)), "That day was still to come when the file was sent, so this counts as not paid. Check it."));
  const rows = lines.map((l) => { const i = itemKey(whole, l, "line_item"); return [i ? link(href, to("item", i), l.item) : esc(l.item), l.qty != null ? esc(num(l.qty)) : "", prices && l.unit_price_usd != null ? `${esc(each(l.unit_price_usd))}` : "", see("order_line", "amount_usd") && l.amount_usd != null ? (sold.includes(l) ? link(href, to("order_line", l._key), cash(l.amount_usd)) : esc(cash(l.amount_usd))) : ""]; });
  return facts(tiles) + told + card("lines", "What is on it", [["Item"], ["How many", 1], ["Price each", 1], ["Amount", 1]], rows, { first: 25, why: made });
}

const TOPS = { customer: customerTop, item: itemTop, supplier: supplierTop, order: orderTop };
/** What on this page rests on a name on their invoices nobody has said for sure (lib/line_names.js). */
function restsOn(whole, ont, kind, x) {
  const at = ont.hides?.("item") ? {} : kind === "customer" ? { orders: true, back: true, who: [x._key] } : kind === "item" ? { sold: true, items: new Set([x._key]) }
    : kind === "order" ? { orders: true, back: true, who: [whole.same("customer", x.account)], on: namesOn(whole, [x]) } : {};
  return doubtNotes(whole, at);
}
/** On an item's own page: what a name nobody can be sure of from the files counts as, said or read, and the four it can be. */
function whatItIs(kind, x, may) {
  const n = kind === "item" && may ? x._name : null;
  if (!n || (n.sure && !n.answered && n.as === "sold")) return "";
  return `<section class="ws-card" data-what-it-is><header class="ws-card-h"><h2 class="ws-label">What this is on your invoices${n.answered ? ", as you said" : ""}</h2></header>${namesForm([{ key: n.key, what: n.what, as: n.as, bills: n.on, cents: n.cents }])}</section>`;
}
export function thingTop(whole, ont, kind, key, { href = () => "#", contact = null, told = "", may = false } = {}) {
  const x = Object.hasOwn(TOPS, kind) && !ont.hides?.(kind) ? whole.get(kind, key) : null;
  return x ? `<div class="tt" data-thing-top="${kind}">${TOPS[kind](whole, ont, x, { href, contact, told: notesHtml(restsOn(whole, ont, kind, x), { may }) + whatItIs(kind, x, may) + told })}</div>` : told;
}
