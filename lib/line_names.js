/**
 * The one short list of names on a business's invoices that its owner is asked about, and the words beside a figure that
 * rests on one of them (docs/build/ONTOLOGY.md, "What a line is"). Hubris reads every name first (lib/line_kinds.js) and
 * uses that reading until the owner answers, so nothing waits. An answer is kept by name (setup.line_names), decides
 * everywhere, and can be changed on the item's own page. Only a name nobody has answered is asked, and only where another
 * reading would change a day somebody ordered, what came back or what they sell.
 *
 *   namesAsked(names)              what is asked, the most money first: [{ key, what, as, bills, cents, sure, asks }]
 *   doubtsIn(papers, same)         { names, orders, only, back }: the names in doubt, and by customer the ones their order days
 *                                  or what they sent back rest on (lib/ontology.js ont.doubts)
 *   doubtNotes(ont, { orders, back, sold, who, items })   what a screen says beside figures of that sort: [{ key, text }].
 *                                  who: the customers it is about (their keys), all of them when left out
 *   namesOn(ont, orders)            the names on these invoices, for `on` above
 *   restsOnThem(ont, who, item)     what a customer's page says beside their figures; with an item, only what is said of that item
 *   daysWait(ont, who), nameWaits(ont, item)   whether words written for a customer may name a day they ordered, or that item
 *   readsIn(spec)                  which of the three a list or a tool reads: { orders, back, sold }
 *   notesHtml(notes, { may })      those notes as a page has them, each with a way to answer for whoever may
 *   namesForm(names), namesScreen(ont, which, { said }), namesLine(n)
 *   namesAnswer(inputs, ont, set, at)   the owner's answers, checked: { setup: (setup) => setup, said, log } or { say }
 *
 * Pure: no clock, no storage, no network.
 */
import { dayValue } from "./model.js";
import { fold } from "./trade_words.js";

export const SAID_AS = { sold: "Something we sell", fee: "A fee or freight", off: "Money off", deposit: "A deposit" };
/** As many names as are asked at once, and as many as a note says. */
export const MOST_ASKED = 5;
const MOST_NOTED = 2, MOST_SAID = 100, MOST_KEPT = 1000;
const SINCE = (ws) => (ws ?? []).find((w) => w.property === "date" && (w.op === ">=" || w.op === ">") && typeof w.value === "string")?.value ?? null;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x, one) => `${x.toLocaleString("en-US")} ${one}${x === 1 ? "" : "s"}`;
const cash = (cents) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const namesHref = (key = null) => `#business?${new URLSearchParams({ names: key ?? "1" })}`;

/** Names kept under one key ("Deposit on order 48113" and "Deposit on order 48250") are one row. */
function grouped(names) {
  const by = new Map();
  for (const x of names) {
    const g = by.get(x.key) ?? by.set(x.key, { key: x.key, what: x.what, as: x.as, bills: 0, cents: 0, sure: true, asks: false, answered: null, size: -1 }).get(x.key), size = Math.abs(x.cents);
    g.bills += x.on; g.cents += x.cents; g.sure &&= x.sure; g.asks ||= x.asks; g.answered ??= x.answered;
    if (size > g.size) Object.assign(g, { what: x.what, as: x.as, size });
  }
  return [...by.values()].sort((a, b) => b.size - a.size || a.what.localeCompare(b.what)).map(({ size: _s, ...g }) => g);
}
export const namesAsked = (names) => grouped(names).filter((g) => g.asks);

export function doubtsIn(papers, same = (x) => x) {
  const out = { all: papers.names, names: namesAsked(papers.names), orders: new Map(), only: new Map(), back: new Map(), last: new Map(), first: new Map() };
  for (const [who, r] of papers.rests) for (const k of ["orders", "only", "back"]) if (r[k].size) {
    const at = same(who), had = out[k].get(at);
    out[k].set(at, had ? new Set([...had, ...r[k]]) : r[k]);
  }
  for (const [who, r] of papers.rests) for (const k of ["last", "first"]) if (r[k].size) { const at = same(who), had = out[k].get(at) ?? out[k].set(at, new Map()).get(at); for (const [x, sure] of r[k]) had.set(x, had.get(x) > sure ? had.get(x) : sure); }
  return out;
}

const SO = {
  orders: { sold: "something you sell, so an invoice for it alone counts as an order", fee: "a fee, so an invoice for it alone is no order", off: "money off, so it is no order", deposit: "a deposit, so it is no order" },
  only: { fee: "a fee, but it is all this customer buys, so each invoice for it is an order" },
  back: { sold: "something you sell, so it counts as goods sent back", fee: "money off, not goods sent back", off: "money off, not goods sent back", deposit: "a deposit, not goods sent back" },
  sold: { sold: "something you sell", fee: "a fee, not something you sell", off: "money off, not something you sell", deposit: "a deposit, not something you sell" },
};
/** What a screen says of the names its figures rest on, the most money first: two of them, and how many more. `last`, `first`: only the day somebody last, or first, ordered is on it; `quiet`: and only where the last is more days ago than this; `since`: only bills from that day on count; `on`: only the names on these lines, for a screen about one invoice. */
export function doubtNotes(ont, { orders = false, last = false, first = false, quiet = null, since = null, opened = null, back = false, sold = false, who = null, items = null, on: only = null, every = false } = {}) {
  const d = ont?.doubts, out = new Map();
  if (!d?.names.length || ont.hides?.("item")) return [];
  const asked = new Set(d.names.map((g) => g.key)), from1 = since && dayValue(since, ont.asOf), day1 = opened && dayValue(opened, ont.asOf);
  // a list of who opened since a day holds nobody whose sure first order is before it
  const keys = who ? new Set(who) : day1 ? new Set([...ont.things("customer").filter((c) => c.first_order >= day1 && ![...(d.first.get(c._key)?.values() ?? [])].some((f) => f && f < day1)).map((c) => c._key), ...[...d.first].filter(([, xs]) => [...xs.values()].every((f) => !f || f >= day1)).map(([at]) => at)]) : null, mine = (at) => !keys || keys.has(at);
  const put = (x, so) => { if ((from1 && x.last < from1) || (only && !only.has(x.id) && !only.has(fold(x.what)))) return; if (asked.has(x.key) && !out.has(x.key)) out.set(x.key, { key: x.key, size: Math.abs(x.cents), text: `“${x.what}” is read as ${SO[so][x.as] ?? SO.sold[x.as]}.` }); };
  const from = (kind) => { for (const [at, xs] of d[kind]) if (mine(at)) for (const x of xs) put(x, kind === "only" && x.as === "sold" ? "orders" : kind); };
  if (orders) { from("orders"); from("only"); }
  else if (last) for (const [at, xs] of d.last) if (mine(at)) for (const [x, sure] of xs) if (quiet == null || !sure || daysTo(sure, ont.asOf) > quiet) put(x, "orders");
  if (first && !orders) for (const [at, xs] of d.first) if (mine(at)) for (const x of xs.keys()) put(x, "orders");
  if (back) from("back");
  if (sold) for (const x of d.all) if (x.asks && !x.below && (items || x.as === "sold" || x.cents > 0) && (!items || items.has(x.id))) put(x, "sold");
  const all = [...out.values()].sort((a, b) => b.size - a.size), most = every ? all.length : MOST_NOTED, more = all.length - most;
  return all.slice(0, most).concat(more > 0 ? [{ key: null, text: `${n(more, "more name")} here ${more === 1 ? "waits" : "wait"} for you to say what ${more === 1 ? "it is" : "they are"}.` }] : []).map(({ key, text }) => ({ key, text }));
}
/** The names on these invoices, the ways a name in doubt may be known: its item, its code and its words. */
export const namesOn = (ont, orders) => new Set(orders.flatMap((o) => ont.linked(o, "has_line", { back: true })).flatMap((l) => [ont.linked(l, "line_item")[0]?._key, l.code && fold(l.code), l.item && fold(l.item)]).filter(Boolean));
/** What a customer's page says of them, and a row of Today about their orders says the same: their orders, and what came back. item: the row is about this one of theirs, so only its own name is said. */
export const restsOnThem = (ont, who, item = null) => doubtNotes(ont, item ? { sold: true, items: new Set([item]) } : { orders: true, back: true, who: [who] });
/** Whether a day somebody ordered, or how often, may be another once the owner says what a name is. Words written for a customer leave it out till then, whoever writes them. */
export function daysWait(ont, who) {
  const d = ont?.doubts;
  if (!d?.names.length) return false;
  const asked = new Set(d.names.map((g) => g.key));
  return ["orders", "only"].some((k) => [...(d[k].get(who) ?? [])].some((x) => asked.has(x.key)));
}
/** Whether this item's own name waits: it may be a fee or a deposit, and never something they bought. */
export const nameWaits = (ont, item) => Boolean(ont?.doubts?.names.length) && [...ont.doubts.all.values()].some((x) => x.asks && (x.id === item || fold(x.what) === item));
const daysTo = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);

/** Money owed is the same whatever a line is called, so what counts only bills still open rests on none of them. */
const OPEN = /"property":"(?:open|days_past_due|past_due_usd|open_usd|left_usd)"/, LAST = /"(?:last_order|days_since_order)"/, OVER = /^(?:over|>|>=)$/;
const FIRST = /"first_order"/, ALL_OF_IT = /^\{"sum":\{"path":\["places"\],"property":"total_usd"/;
const DAYS = /"(?:orders|last_order_usd|avg_order_usd|usual_gap_days|longest_gap_days|days_past_usual|gap_this_long_pct|stands|stopped|last_4_weeks_usd|usual_4_weeks_usd|spend_change_pct)"/;
/** Every figure of a list but what it shows of one row once that row is opened: that has its own page and its own words. */
export function readsIn(spec) {
  const tool = spec?.tool ?? (spec?.blocks ? spec : null), { name: _n, asked: _a, every: _e, tool: _t, ...own } = spec ?? {};
  if (!tool) {
    const s = JSON.stringify(own), quiet = own.measure === "days_since_order" && OVER.test(own.op) ? own.value : null;
    if (OPEN.test(s.replace(/"(?:measure|reading|field)":/g, '"property":'))) return { orders: false, back: false, sold: false };
    return { orders: Boolean(own.reading || own.measure) && !LAST.test(s) && !FIRST.test(s) || DAYS.test(s), back: /return|sent_back|credited_usd/.test(s), sold: /"of":"(?:item|order_line)"|"(?:items|invoice_lines|has_line|line_item)"/.test(s), ...(LAST.test(s) ? { last: true, ...(quiet != null ? { quiet } : {}) } : {}), ...(FIRST.test(s) ? { first: true } : {}) };
  }
  // what a customer's bills come to is the same whichever of them are orders
  const owes = OPEN.test(JSON.stringify(tool.where ?? [])), parts = (tool.blocks ?? []).filter((b) => b.block !== "details" && b.block !== "check" && !(b.block === "calculation" && (OPEN.test(JSON.stringify(b.formula ?? {})) || ALL_OF_IT.test(JSON.stringify(b.formula ?? {})))));
  const s = JSON.stringify([tool.where ?? [], tool.any ?? [], parts]), of = tool.of, quiet = (tool.where ?? []).find((w) => w.property === "days_since_order" && OVER.test(w.op))?.value ?? null;
  const sums = (tool.where ?? []).map((w) => (w.op === ">" && w.value === 0 ? tool.blocks?.find((b) => b.name === w.property)?.formula : null)).filter(Boolean).map((f) => SINCE(Object.values(f)[0]?.where)).find(Boolean);
  const since = SINCE(tool.where) ?? (of === "item" ? sums : null) ?? null, opened = of === "customer" ? (tool.where ?? []).find((w) => w.property === "first_order" && /^>=?$/.test(w.op))?.value ?? null : null;
  const bills = (of === "order" && !owes) || /"places"/.test(s);
  return { orders: bills || (of === "customer" && DAYS.test(s)), back: bills || of === "return" || of === "order_line" || /"(?:returned_usd|credited_usd|returns|sent_back)"/.test(s),
    sold: of === "item" || of === "order_line" || /"(?:has_line|line_item|times_bought|days_since_item)"/.test(s), ...(of === "customer" && LAST.test(s) ? { last: true, ...(quiet != null ? { quiet } : {}) } : {}), ...(of === "customer" && FIRST.test(s) ? { first: true } : {}), ...(since ? { since } : {}), ...(opened ? { opened } : {}) };
}

/** One note to a screen, with one way to answer it. */
export const notesHtml = (notes, { may = true } = {}) => (notes.length ? `<div class="ln-notes" data-doubt><p class="ow-note">${notes.map((x) => esc(x.text)).join(" ")}${may ? ` <a href="${esc(namesHref(notes.length === 1 ? notes[0].key : null))}">${notes.length === 1 ? "Not right? Say what it is" : "Not right? Say what they are"}</a>` : ""}</p></div>` : "");

/** The names, each with how often it is billed and what it comes to, our reading chosen. One press keeps them all. */
export function namesForm(names, { end = "" } = {}) {
  const row = (g) => `<tr><th scope="row">${esc(g.what)}</th><td class="ws-num" data-l="How often">${esc(n(g.bills, "invoice"))}</td><td class="ws-num" data-l="Comes to">${esc(cash(g.cents))}</td><td data-l="What it is"><select name="${esc(g.key)}" aria-label="What is ${esc(g.what)}?">${Object.entries(SAID_AS).map(([k, w]) => `<option value="${k}"${k === g.as ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></td></tr>`;
  return `<form class="ow-pick ln-pick" data-names-form><table class="ws-table"><thead><tr><th scope="col">On your invoices</th><th scope="col" class="ws-num">How often</th><th scope="col" class="ws-num">Comes to</th><th scope="col">What it is</th></tr></thead><tbody>${names.map(row).join("")}</tbody></table>`
    + `<div class="ow-pick-end"><button type="submit" class="ws-btn ws-btn-1">${names.length === 1 ? "Keep it" : "Keep these"}</button>${end}<span class="ow-note" role="status" aria-live="polite" data-names-said></span></div></form>`;
}
/** which: a name's key, for that one alone; anything else, the ones that wait. */
export function namesScreen(ont, which = null, { said = "" } = {}) {
  const d = ont.doubts, one = typeof which === "string" ? grouped(d.all).find((g) => g.key === which) : null, names = one ? [one] : d.names.slice(0, MOST_ASKED), more = one ? 0 : d.names.length - names.length;
  const head = said ? `<p class="ow-said" role="status">${esc(said)}</p>` : "";
  if (!names.length) return `<h1 class="ow-greeting">What are these on your invoices?</h1>${head}<p class="ow-line">Nothing waits. To change one, open it from your items.</p>`;
  return `<h1 class="ow-greeting">${one ? `What is ${esc(one.what)}?` : "What are these on your invoices?"}</h1>${head}<p class="ow-line">${one ? "It counts this way everywhere once you keep it." : `Hubris has read each one. Change any that are wrong, then keep them.${more ? ` ${more} more after these.` : ""}`}</p><section class="ws-card ln-card">${namesForm(names)}</section>`;
}
/** The line on Today and on the map while names wait. It holds nothing back. */
export const namesLine = (many) => (many ? `<aside class="td-line1" data-waits="names"><span><b>${many === 1 ? "1 name on your invoices" : `${many} names on your invoices`}</b> Hubris isn't sure of</span><a class="ws-btn" href="${esc(namesHref())}">Say what ${many === 1 ? "it is" : "they are"}</a></aside>` : "");

export function namesAnswer(inputs, ont, set, at) {
  const known = new Map(grouped(ont?.doubts?.all ?? []).map((g) => [g.key, g])), given = set && typeof set === "object" && !Array.isArray(set) ? Object.entries(set) : [];
  if (!given.length || given.length > MOST_SAID) return { say: "Nothing to keep there." };
  if (given.some(([k, as]) => !known.has(k) || !Object.hasOwn(SAID_AS, as))) return { say: "One of those isn't on your invoices any more. Open the list again." };
  const kept = Object.fromEntries(given.map(([k, as]) => [k, { as, at }])), names = { ...(inputs?.setup?.line_names ?? {}), ...kept };
  if (Object.keys(names).length > MOST_KEPT) return { say: "That is more names than Hubris can keep." };
  return { setup: (s) => ({ ...s, line_names: { ...(s.line_names ?? {}), ...kept } }), log: { what: "names_said", detail: { names: Object.fromEntries(given) } },
    said: given.length === 1 ? `Kept. ${known.get(given[0][0]).what} counts as ${SAID_AS[given[0][1]].toLowerCase().replace("we sell", "you sell")} everywhere now.` : `Kept: ${given.length} names, counted that way everywhere now.` };
}
