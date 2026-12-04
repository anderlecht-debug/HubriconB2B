/**
 * The buyer ordering page's screens (docs/build/SPEC.md section 11, "What the buyer sees", task 11b), as HTML
 * strings, so the browser (assets/order.js) and the tests draw the same thing. The buyer is on a phone, in a
 * hurry, at 6 a.m., and has never heard of Hubricon: one column, the distributor's name large, the reorder on
 * the first screen, and no menu, no account, no photographs and nothing to sign up for.
 *
 *   orderScreen(view, cart)              the header, the repeat panel and its button, the one suggestion, the
 *                                         usuals with plus and minus, and the bar fixed to the bottom once
 *                                         anything is in the order
 *   reviewScreen(view, cart, { asks })   the lines, the total, the delivery day, the note, what must be asked,
 *                                         and "Confirm order"
 *   doneScreen(done)                     the tick, "Order placed.", the delivery day, the order number, the
 *                                         distributor's phone
 *   callScreen({ business, phone, say }) the fallback: never an error, the distributor's number to call
 *
 * cart: { items: { [item]: qty }, note }. Every price is the one the route sent: the account's own.
 */
export const money = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const SHORT_DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const SHORT_MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
/** "MON 23 NOV", for the repeat panel's tag. */
export const tagDate = (iso) => { const d = new Date(`${iso}T00:00:00Z`); return `${SHORT_DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${SHORT_MONTHS[d.getUTCMonth()]}`; };
const tel = (p) => `tel:${String(p).replace(/[^\d+]/g, "")}`;

const SEAL = `<footer class="or-foot"><span class="or-seal"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M13 12h5a2 2 0 0 1 2 2v15.5h24V14a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v36a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V34.5H20V50a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V14a2 2 0 0 1 2-2z" fill="currentColor"/><circle cx="36" cy="32" r="7.5" fill="currentColor"/></svg>Hubricon</span></footer>`;

const head = (view) => `<header class="or-head"><h1 class="or-biz">${esc(view.business)}</h1><p class="or-for">ORDER FOR ${esc(String(view.account).toUpperCase())}</p></header>`;

/** Every item the page can price: the usuals and the one suggestion. */
export const catalogOf = (view) => {
  const m = new Map((view.usuals ?? []).map((u) => [u.item, u]));
  if (view.suggestion) m.set(view.suggestion.item, view.suggestion);
  return m;
};

/** The order as it stands: its lines at the account's prices, the number of items and the total. */
export function cartLines(view, cart) {
  const cat = catalogOf(view);
  const lines = Object.entries(cart?.items ?? {}).filter(([item, q]) => q > 0 && cat.has(item))
    .map(([item, qty]) => ({ item, name: cat.get(item).name, qty, cents: cat.get(item).cents }));
  return { lines, count: lines.reduce((s, l) => s + l.qty, 0), total: lines.reduce((s, l) => s + l.qty * l.cents, 0) };
}

function repeatPanel(view, { more = false } = {}) {
  const last = view.last;
  if (!last?.lines?.length) return "";
  const shown = more ? last.lines : last.lines.slice(0, 5);
  const rest = last.lines.length - shown.length;
  return `<section class="or-repeat" aria-labelledby="or-last"><p class="or-tag" id="or-last">YOUR LAST ORDER · ${tagDate(last.when)}</p>`
    + `<ul class="or-lines">${shown.map((l) => `<li><span>${esc(l.name)}</span><span class="or-q">${l.qty}</span></li>`).join("")}</ul>`
    + (rest > 0 ? `<button type="button" class="or-more" data-more>and ${rest} more</button>` : "")
    + `<p class="or-total">${money(last.total)}</p><p class="or-when">Arrives ${esc(view.delivery.words)}</p>`
    + `<button type="button" class="or-go" data-repeat>Repeat last order</button></section>`;
}

function suggestionLine(view, cart) {
  const s = view.suggestion;
  if (!s) return "";
  const added = (cart?.items?.[s.item] ?? 0) > 0;
  return `<p class="or-suggest">${esc(s.says)} <span class="or-suggest-p">${esc(s.name)}, ${money(s.cents)}.</span>`
    + (added ? `<span class="or-added">Added</span>` : `<button type="button" class="or-add" data-add="${esc(s.item)}">Add</button>`) + `</p>`;
}

function usualRow(u, qty) {
  return `<li class="or-usual" data-row="${esc(u.item)}"><div class="or-u-name"><span>${esc(u.name)}</span><span class="or-u-price">${money(u.cents)}</span></div>`
    + `<div class="or-step"><button type="button" class="or-pm" data-step="-1" data-item="${esc(u.item)}" aria-label="One fewer ${esc(u.name)}"${qty ? "" : " disabled"}>−</button>`
    + `<span class="or-n" aria-live="polite">${qty}</span>`
    + `<button type="button" class="or-pm" data-step="1" data-item="${esc(u.item)}" aria-label="One more ${esc(u.name)}">+</button></div></li>`;
}

export function orderScreen(view, cart = { items: {} }, { more = false, search = "" } = {}) {
  const q = String(search).trim().toLowerCase();
  const usuals = (view.usuals ?? []).filter((u) => !q || u.name.toLowerCase().includes(q));
  const { count, total } = cartLines(view, cart);
  return `${head(view)}<main class="or-main">${repeatPanel(view, { more })}${suggestionLine(view, cart)}`
    + `<section class="or-usuals" aria-labelledby="or-usuals-h"><h2 class="or-tag" id="or-usuals-h">YOUR USUALS</h2>`
    + (view.search ? `<input class="or-search" type="search" placeholder="Find an item" value="${esc(search)}" data-search aria-label="Find an item">` : "")
    + `<ul class="or-list">${usuals.map((u) => usualRow(u, cart?.items?.[u.item] ?? 0)).join("")}</ul></section></main>`
    + (count ? `<div class="or-bar" role="region" aria-label="Your order"><span>${count} ${count === 1 ? "item" : "items"} · ${money(total)}</span><button type="button" class="or-bar-go" data-review>Review order</button></div>` : "")
    + SEAL;
}

export function reviewScreen(view, cart, { asks = [], sending = false, say = "" } = {}) {
  const { lines, total } = cartLines(view, cart);
  return `${head(view)}<main class="or-main"><section class="or-review" aria-labelledby="or-review-h"><h2 class="or-tag" id="or-review-h">YOUR ORDER</h2>`
    + `<ul class="or-lines">${lines.map((l) => `<li><span>${esc(l.name)}</span><span class="or-q">${l.qty} × ${money(l.cents)}</span></li>`).join("")}</ul>`
    + `<p class="or-total">${money(total)}</p><p class="or-when">Arrives ${esc(view.delivery.words)}</p>`
    + `<label class="or-note"><span>Note (optional)</span><textarea maxlength="300" rows="2" placeholder="Leave at the back door" data-note>${esc(cart?.note ?? "")}</textarea></label>`
    + (asks.length ? `<div class="or-asks" role="alert">${asks.map((a) => `<p>${esc(a.say)}</p>`).join("")}`
      + `<div class="or-ask-do"><button type="button" class="or-go" data-yes>Yes, send it</button><button type="button" class="or-back" data-back>Change it</button></div></div>`
      : `<button type="button" class="or-go" data-confirm${sending ? " disabled" : ""}>${sending ? "Sending…" : "Confirm order"}</button>`)
    + (say ? `<p class="or-say" role="status">${esc(say)}</p>` : "")
    + (asks.length ? "" : `<button type="button" class="or-back" data-back>Back</button>`)
    + `</section></main>${SEAL}`;
}

export function doneScreen(done) {
  return `<main class="or-main or-done"><p class="or-tick" aria-hidden="true">✓</p><h1 class="or-done-h">Order placed.</h1>`
    + `<p class="or-done-when">Arrives ${esc(done.delivery.words)}.</p><p class="or-number">ORDER ${esc(done.number)}</p>`
    + (done.phone ? `<p class="or-change">Need to change it? Call ${esc(done.business)} at <a href="${tel(done.phone)}">${esc(done.phone)}</a>.</p>` : "")
    + `</main>${SEAL}`;
}

export function callScreen({ business = "your supplier", phone = "", say = "" } = {}) {
  return `<main class="or-main or-done"><h1 class="or-done-h">${esc(say || `Call ${business} to place this order.`)}</h1>`
    + (phone ? `<a class="or-go or-call" href="${tel(phone)}">Call ${esc(phone)}</a>` : "")
    + `</main>${SEAL}`;
}
