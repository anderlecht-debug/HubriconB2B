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
 *   readsIn(spec)                  which of the three a list or a tool reads: { orders, back, sold }
 *   notesHtml(notes, { may })      those notes as a page has them, each with a way to answer for whoever may
 *   namesForm(names), namesScreen(ont, which, { said }), namesLine(n)
 *   namesAnswer(inputs, ont, set, at)   the owner's answers, checked: { setup: (setup) => setup, said, log } or { say }
 *
 * Pure: no clock, no storage, no network.
 */
export const SAID_AS = { sold: "Something we sell", fee: "A fee or freight", off: "Money off", deposit: "A deposit" };
/** As many names as are asked at once, and as many as a note says. */
export const MOST_ASKED = 10;
const MOST_NOTED = 2, MOST_KEPT = 1000;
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
  const out = { all: papers.names, names: namesAsked(papers.names), orders: new Map(), only: new Map(), back: new Map() };
  for (const [who, r] of papers.rests) for (const k of ["orders", "only", "back"]) if (r[k].size) {
    const at = same(who), had = out[k].get(at);
    out[k].set(at, had ? new Set([...had, ...r[k]]) : r[k]);
  }
  return out;
}

const SO = {
  orders: { sold: "something you sell, so a bill for it alone counts as an order", fee: "a fee, so a bill for it alone is no order", off: "money off, so it is no order", deposit: "a deposit, so it is no order" },
  only: { fee: "a fee, but it is all this customer buys, so each bill for it is an order" },
  back: { sold: "something you sell, so it counts as goods sent back", fee: "money off, not goods sent back", off: "money off, not goods sent back", deposit: "a deposit, not goods sent back" },
  sold: { sold: "something you sell", fee: "a fee, not something you sell", off: "money off, not something you sell", deposit: "a deposit, not something you sell" },
};
export function doubtNotes(ont, { orders = false, back = false, sold = false, who = null, items = null } = {}) {
  const d = ont?.doubts, out = new Map();
  if (!d?.names.length || ont.hides?.("item")) return [];
  const asked = new Set(d.names.map((g) => g.key)), keys = who && new Set(who);
  const put = (x, so) => { if (asked.has(x.key) && !out.has(x.key)) out.set(x.key, { key: x.key, size: Math.abs(x.cents), text: `“${x.what}” is read as ${SO[so][x.as] ?? SO.sold[x.as]}.` }); };
  const from = (kind) => { for (const [at, xs] of d[kind]) if (!keys || keys.has(at)) for (const x of xs) put(x, kind === "only" && x.as === "sold" ? "orders" : kind); };
  if (orders) { from("orders"); from("only"); }
  if (back) from("back");
  if (sold) for (const x of d.all) if (x.asks && !x.below && (!items || items.has(x.id))) put(x, "sold");
  const all = [...out.values()].sort((a, b) => b.size - a.size), more = all.length - MOST_NOTED;
  return all.slice(0, more === 1 ? MOST_NOTED + 1 : MOST_NOTED).concat(more > 1 ? [{ key: null, text: `${more} more names on your invoices are read the same way, until you say.` }] : []).map(({ key, text }) => ({ key, text }));
}

/** Money owed is the same whatever a line is called, so a list of what is still open rests on none of them. */
const OWED = /past_due|"open_usd"|"(?:property|field)":"open","op":"=","value":true/;
export function readsIn(spec) {
  const s = JSON.stringify(spec ?? {}), figure = !spec?.tool && !spec?.query && !spec?.blocks && Boolean(spec?.reading || spec?.measure);
  const orders = figure || (!OWED.test(s) && /"(?:places|orders|accounts|last_order|first_order|days_since_order|usual_gap_days|days_past_usual|gap_this_long_pct|stopped|times_bought|days_since_item)"|"of":"(?:order|customer)"/.test(s));
  return { orders, back: /return|sent_back|credited_usd/.test(s), sold: /"of":"(?:item|order_line)"|"(?:items|invoice_lines|has_line|line_item)"/.test(s) };
}

export const notesHtml = (notes, { may = true } = {}) => (notes.length ? `<div class="ln-notes" data-doubt>${notes.map((x) => `<p class="ow-note">${esc(x.text)}${may ? ` <a href="${esc(namesHref(x.key))}">${x.key ? "Not right? Say what it is" : "See them"}</a>` : ""}</p>`).join("")}</div>` : "");

/** The names, each with how often it is billed and what it comes to, our reading chosen. One press keeps them all. */
export function namesForm(names, { end = "" } = {}) {
  const row = (g) => `<tr><th scope="row">${esc(g.what)}</th><td class="ws-num" data-l="How often">${esc(n(g.bills, "bill"))}</td><td class="ws-num" data-l="Comes to">${esc(cash(g.cents))}</td><td data-l="What it is"><select name="${esc(g.key)}" aria-label="What is ${esc(g.what)}?">${Object.entries(SAID_AS).map(([k, w]) => `<option value="${k}"${k === g.as ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></td></tr>`;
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
  if (!given.length || given.length > MOST_ASKED) return { say: "Nothing to keep there." };
  if (given.some(([k, as]) => !known.has(k) || !Object.hasOwn(SAID_AS, as))) return { say: "One of those isn't on your invoices any more. Open the list again." };
  const kept = Object.fromEntries(given.map(([k, as]) => [k, { as, at }])), names = { ...(inputs?.setup?.line_names ?? {}), ...kept };
  if (Object.keys(names).length > MOST_KEPT) return { say: "That is more names than Hubris can keep." };
  return { setup: (s) => ({ ...s, line_names: { ...(s.line_names ?? {}), ...kept } }), log: { what: "names_said", detail: { names: Object.fromEntries(given) } },
    said: given.length === 1 ? `Kept. ${known.get(given[0][0]).what} counts as ${SAID_AS[given[0][1]].toLowerCase().replace("we sell", "you sell")} everywhere now.` : `Kept: ${given.length} names, counted that way everywhere now.` };
}
