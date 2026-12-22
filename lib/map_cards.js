/**
 * The first card on a customer's and an item's page of the map (lib/ontology_page.js objectScreen, drawn as `top`): the
 * thing an owner opens that page to find out, worked out from their own lines.
 *
 *   firstCard(whole, inputs, kind, key, { seat, href })   -> { html, instead }
 *       instead: the links whose tables this card says better, for objectScreen to leave out (the same `instead`)
 *   whatTheyBuy(whole, inputs, key, o)   a customer: how they stand, what they stopped buying, and each item bought in the
 *                                        last 12 months. How they stand is lib/attack.js's, the one Today shows
 *   whoBuysIt(whole, key, o)             an item: what the supplier's last change did, who has bought since, and what each
 *                                        customer pays
 *   costStep(bills)                      the last change in what an item costs you: { was, now, day, supplier }, was null
 *                                        when it never changed; or null with no cost on any bill
 *
 * Both read the whole map (lib/ontology.js ontologyOf) and are told whose eyes it is for (lib/access.js seatOf): with the
 * dollars taken out a credit reads as a sale, so what a person may not see is left out here, in the columns, the
 * sentences and the order of the rows. A credit or a free sample is never a purchase, a price or a cost.
 *
 * Pure: no clock, no storage, no network.
 */
import { attack, isPurchase, itemKeys, itemRhythms } from "./attack.js";
import { ordersOf } from "./firstrun.js";
import { joinedRows } from "./resolve.js";
import { RULES } from "./rules.js";

const DAY = 86400000, YEAR = 365;
const dayNo = (iso) => Math.floor(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x).toLocaleString("en-US");
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
/** Whole dollars, as Today writes a year's; and a price to the cent, or past it where the file goes past it. */
const whole$ = (x) => `${Math.round(x) < 0 ? "-" : ""}$${n(Math.abs(Math.round(x)))}`;
const price$ = (x) => `${x < 0 ? "-" : ""}$${Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
const days = (k) => `${n(k)} ${k === 1 ? "day" : "days"}`;
const every = (k) => (k === 1 ? "every day" : `every ${days(k)}`);
const customers = (k) => `${n(k)} ${k === 1 ? "customer" : "customers"}`;
/** At most this many rows in a card. Past it the head says how many there are. */
const MOST = 200;
const EVERYTHING = { costs: true, prices: true };

/** A card: its label, what it covers, its sentences, and its table. cols: [name, how a row's cell reads, is it a number]. */
function card(label, right, said, cols, rows) {
  const cls = (c) => (c[2] ? ' class="ws-num"' : "");
  const body = rows.slice(0, MOST).map((r) => `<tr>${cols.map((c, i) => (i === 0 ? `<th scope="row">${c[1](r)}</th>` : `<td${cls(c)}${c[3] ? "" : ` data-l="${esc(c[0])}"`}>${c[1](r)}</td>`)).join("")}</tr>`).join("");
  return `<section class="ws-card mc"><header class="ws-card-h"><h2 class="ws-label">${esc(label)}</h2><p class="ws-label ws-count">${esc(rows.length > MOST ? `${MOST} of ${n(rows.length)}, ${right}` : right)}</p></header>`
    + (said.length ? `<div class="mc-say">${said.map((s) => `<p>${s}</p>`).join("")}</div>` : "")
    + (rows.length ? `<div class="ws-scroll"><table class="ws-table"><thead><tr>${cols.map((c) => `<th scope="col"${cls(c)}>${c[3] ? `<span class="sr-only">${esc(c[0])}</span>` : esc(c[0])}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>` : "") + "</section>";
}

/** The day each run of one price began, from priced lines [{ day, line, price }] in any order: the last run, and the price before a day. */
function pricesOf(lines) {
  const s = [...lines].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.line - b.line));
  if (!s.length) return null;
  let i = s.length - 1;
  while (i > 0 && s[i - 1].price === s[i].price) i--;
  return { now: s.at(-1).price, since: s[i].day, before: (d) => s.filter((x) => x.day < d).at(-1)?.price ?? null };
}

// ── a customer ──
/** The orders that are orders, never a credit alone, and how many days usually lie between them: over the last 12 gaps, as Today's table counts it. */
function rhythmOf(os) {
  const placed = os.filter((o) => o.cents > 0);
  const gaps = placed.slice(1).map((o, i) => dayNo(o.when) - dayNo(placed[i].when)).slice(-12);
  return { placed, gap: placed.length >= 3 ? Math.round(median(gaps)) : 0, last: placed.at(-1)?.when ?? null };
}

export function whatTheyBuy(whole, inputs, key, { seat = EVERYTHING, href = () => "#" } = {}) {
  const x = whole.get("customer", key), none = { html: "", instead: [] };
  if (!x) return none;
  const all = joinedRows(inputs).rows ?? [], end = whole.asOf, who = x.account;
  // an order is a customer number and an invoice number together (ordersOf), so every line under this one's number comes too
  const nos = new Set(all.filter((r) => r.who === who && r.whoNo).map((r) => r.whoNo));
  const rows = all.filter((r) => r.when && r.when <= end && (r.who === who || nos.has(r.whoNo))), mine = rows.filter((r) => r.who === who);
  const os = ordersOf(rows).get(who) ?? [], { placed, gap, last } = rhythmOf(os);
  if (!last) return none;

  // how they stand is one account's own days and dollars, so it is asked of their lines alone: the same answer as of every line
  const read = attack({ rows, asOf: end }), slip = read.slips[who], less = slip?.rule === "SLIPPING_LESS";
  // that their orders shrank is read off dollars: to someone who may not see prices they stand as their order days say
  const state = less && !seat.prices ? slip.before : read.states[who];
  const quiet = state === "lost" || (state === "slipping" && !less), since = dayNo(end) - dayNo(last), usual = gap > 0 ? `usually ${every(gap)}` : "";
  const lastSaid = `Last order ${day(last)}${usual ? `, ${usual}` : ""}.`;
  const S = RULES.SLIPPING_LESS, avg = (xs) => Math.floor(xs.reduce((s, o) => s + o.cents, 0) / Math.max(1, xs.length) / 100);
  const said = [quiet ? `<b>${state === "lost" ? "Stopped ordering" : "Slipping"}.</b>${usual ? ` Usually orders ${every(gap)}.` : ""} Nothing since ${day(last)}: ${days(since)}.`
    : state === "slipping" ? `<b>Slipping.</b> ${lastSaid} Their last ${S.recent} orders averaged ${whole$(avg(placed.slice(-S.recent)))}, against ${whole$(avg(placed.slice(-(S.recent + S.before), -S.recent)))} over the ${S.before} before.`
    : state === "won back" ? `<b>Came back.</b> ${lastSaid}`
    // too few orders in the year to be called late, or too few at all to have a usual: said as it is, never "on rhythm"
    : !usual || since > RULES.SLIPPING_LATE.lateTimesGap * gap ? `Last order ${day(last)}, ${since === 0 ? "the last day in your invoices" : `${days(since)} before the last day in your invoices`}.${usual ? ` They ${usual.replace("usually", "usually order")}.` : ""}`
    : `<b>On rhythm.</b> ${lastSaid}`];

  const itemOf = itemKeys(all.filter((r) => r.when && r.when <= end));
  const items = itemRhythms(mine, os, end, itemOf).filter((i) => i.k).map((i) => {
    const of = mine.filter((r) => itemOf(r) === i.k), thing = whole.get("item", i.k);
    const p = pricesOf(of.filter((r) => isPurchase(r) && r.unitCents != null).map((r) => ({ day: r.when, line: r.line, price: r.unitExact ?? r.unitCents / 100 })));
    // what it came to is less its credits, so the items add up to the year Today shows
    return { ...i, title: thing?.item ?? of.at(-1).what ?? i.k, thing, stopped: i.stopped && !quiet, usd: of.reduce((s, r) => s + (dayNo(end) - dayNo(r.when) < YEAR ? r.cents : 0), 0) / 100, pays: p?.now ?? null };
  });
  const gone = items.filter((i) => i.stopped).length;
  if (gone) said.push(`Still ordering, but ${gone === 1 ? "1 item they used to buy has" : `${n(gone)} items they used to buy have`} stopped. Worth asking about.`);
  if (!items.length) said.push("Nothing bought in the last 12 months.");
  // an order by dollars says what they spend most on, so without prices they come by name
  items.sort((a, b) => b.stopped - a.stopped || (seat.prices ? b.usd - a.usd : 0) || a.title.localeCompare(b.title));
  const T = RULES.ITEM_STOPPED.minTimes;
  const cols = [
    ["Item", (i) => (i.thing ? `<a href="${esc(href({ thing: "item", key: i.thing._key }))}">${esc(i.title)}</a>` : esc(i.title))],
    ...(gone ? [["State", (i) => (i.stopped ? '<span class="ws-state">Stopped</span>' : ""), false, true]] : []),
    ["Last bought", (i) => day(i.last)],
    ["Usually every", (i) => (i.times >= T && i.gap > 0 ? days(i.gap) : `<span class="ws-none">${i.times === 1 ? "Bought once" : i.times === 2 ? "Bought twice" : `Bought ${n(i.times)} times`}</span>`)],
    ...(seat.prices ? [["Last 12 months", (i) => whole$(i.usd), true], ["Pays now", (i) => (i.pays == null ? '<span class="ws-none">No price</span>' : price$(i.pays)), true]] : []),
  ];
  return { html: card("What they buy", "Last 12 months", said, cols, items), instead: items.length ? ["pays"] : [] };
}

// ── an item ──
export function costStep(bills = []) {
  const s = bills.filter((b) => !b.credit && b.unit_cost_usd > 0 && b.date).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (!s.length) return null;
  // two suppliers' prices for one item are not a change in either's: read on the supplier of the last bill
  const last = s.at(-1), theirs = s.filter((b) => b.supplier === last.supplier);
  let i = theirs.length - 1;
  while (i > 0 && theirs[i - 1].unit_cost_usd === last.unit_cost_usd) i--;
  return { was: i > 0 ? theirs[i - 1].unit_cost_usd : null, now: last.unit_cost_usd, day: theirs[i].date, supplier: last.supplier ?? null };
}

export function whoBuysIt(whole, key, { seat = EVERYTHING, href = () => "#" } = {}) {
  const it = whole.get("item", key);
  if (!it) return { html: "", instead: [] };
  const end = dayNo(whole.asOf), step = costStep(whole.linked(it, "bill_item")), by = new Map();
  for (const l of whole.linked(it, "line_item")) {
    const id = whole.same("customer", l.account), x = by.get(id) ?? by.set(id, { id, account: l.account, last: null, units: 0, counted: false, priced: [] }).get(id);
    const inYear = end - dayNo(l.date) < YEAR, credit = l.amount_usd < 0 || l.qty < 0;
    if (inYear && l.qty != null) { x.units += credit ? -Math.abs(l.qty) : l.qty; x.counted = true; }
    if (credit || !(l.amount_usd > 0) || l.unit_price_usd <= 0 && l.unit_price_usd != null) continue;
    if (!x.last || l.date > x.last) x.last = l.date;
    if (l.unit_price_usd != null) x.priced.push({ day: l.date, line: l._cite?.lines?.[0] ?? 0, price: l.unit_price_usd });
  }
  const buyers = [...by.values()].filter((x) => x.last).map((x) => ({ ...x, thing: whole.get("customer", x.account), price: pricesOf(x.priced) }));
  if (!buyers.length) return { html: "", instead: [] };
  const rows = buyers.filter((x) => end - dayNo(x.last) < YEAR);

  const said = [];
  if (seat.costs && step?.was != null) {
    const up = step.now > step.was, from = `from ${price$(step.was)} to ${price$(step.now)} on ${day(step.day)}`;
    said.push(`<b>${esc(step.supplier ?? "Your supplier")} ${up ? "put it up" : "brought it down"} ${from}.</b>`);
    const after = buyers.filter((x) => x.last >= step.day);
    // a customer who first bought it since has no price from before: neither at the old price nor moved off it
    const known = after.map((x) => [x.price?.before(step.day), x.price?.now]).filter(([was]) => was != null), old = known.filter(([was, now]) => was === now).length;
    const still = !seat.prices || !known.length ? "" : after.length === 1 ? (old ? " They still pay what they paid before." : " They pay a new price.")
      : !old ? (known.length === 1 ? " The one who had bought it before pays a new price." : ` None of the ${n(known.length)} who had bought it before still pay what they paid.`)
      : old === after.length ? ` All ${n(old)} still pay what they paid before.` : ` ${n(old)} of them still ${old === 1 ? "pays" : "pay"} what they paid before.`;
    said.push(after.length ? `${customers(after.length)} ${after.length === 1 ? "has" : "have"} bought it since.${still}` : "No customer has bought it since.");
  }
  if (!rows.length) said.push("No customer has bought it in the last 12 months.");
  const counted = rows.some((x) => x.counted), name = (a, b) => a.account.localeCompare(b.account);
  rows.sort((a, b) => (counted ? b.units - a.units : 0) || name(a, b));
  const priced = seat.prices && rows.some((x) => x.price), keeps = priced && seat.costs && step;
  const cols = [
    ["Customer", (x) => (x.thing ? `<a href="${esc(href({ thing: "customer", key: x.thing._key }))}">${esc(x.thing.account)}</a>` : esc(x.account))],
    ...(priced ? [["Pays now", (x) => (x.price ? price$(x.price.now) : '<span class="ws-none">No price</span>'), true], ["Since", (x) => (x.price ? day(x.price.since) : "")]] : []),
    ...(keeps ? [["You keep", (x) => (x.price?.now > 0 ? `${Math.round(((x.price.now - step.now) / x.price.now) * 100)}%` : ""), true]] : []),
    ...(counted ? [["Units, 12 months", (x) => (x.counted ? n(x.units) : '<span class="ws-none">Not said</span>'), true]] : []),
    ["Last bought", (x) => day(x.last)],
  ];
  return { html: card(seat.prices ? "Who buys it, and what each pays" : "Who buys it", `${customers(rows.length)} in the last 12 months`, said, cols, rows),
    instead: rows.length ? ["line_item", "price_item"] : [] };
}

/** The first card of a thing's page, for whoever is looking: nothing for the other kinds. */
export function firstCard(whole, inputs, kind, key, o = {}) {
  return kind === "customer" ? whatTheyBuy(whole, inputs, key, o) : kind === "item" ? whoBuysIt(whole, key, o) : { html: "", instead: [] };
}
