/**
 * The buyer ordering page's screens (docs/history/SPEC.md section 11; tasks 11b, 15a, 15b) as HTML strings, so the
 * browser (assets/order.js) and the tests draw the same thing: one column for a phone in a hurry, the reorder first,
 * no menu, no account, nothing to sign up for. orderScreen: the header, the repeat panel, the one suggestion, the
 * usuals, the bar once anything is in the order, then standingSection (skip, pause, change or stop each standing
 * order), bookSection (book a time) and emailSection (where confirmations and invoices go); with st, the editor of a
 * standing order instead. reviewScreen asks and confirms; doneScreen offers a standing order and the email;
 * callScreen is the fallback, never an error. Every price is the one the route sent: the account's own.
 */
export const money = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const SHORT_DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const SHORT_MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
/** "MON 23 NOV", for the repeat panel's tag. */
export const tagDate = (iso) => { const d = new Date(`${iso}T00:00:00Z`); return `${SHORT_DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${SHORT_MONTHS[d.getUTCMonth()]}`; };
const li = (a, b) => `<li><span>${esc(a)}</span><span class="or-q">${esc(b)}</span></li>`;
const tel = (p) => `tel:${String(p).replace(/[^\d+]/g, "")}`;

const SEAL = `<footer class="or-foot"><span class="or-seal"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 11a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v14h14V11a3 3 0 0 1 3-3h5.3a3 3 0 0 1 2.6 1.5l11.6 21a3 3 0 0 1 0 2.9L47.9 54.5a3 3 0 0 1-2.6 1.5H40a3 3 0 0 1-3-3V39H23v14a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3z" fill="currentColor"/><circle cx="36" cy="32" r="7.5" fill="currentColor"/></svg>Hubricon</span></footer>`;

const head = (view) => `<header class="or-head"><h1 class="or-biz">${esc(view.business)}</h1><p class="or-for">ORDER FOR ${esc(String(view.account).toUpperCase())}</p></header>`;

export const catalogOf = (view) => {
  const m = new Map((view.usuals ?? []).map((u) => [u.item, u]));
  if (view.suggestion) m.set(view.suggestion.item, view.suggestion);
  return m;
};

/** The order as it stands, at the account's prices. */
export function cartLines(view, cart) {
  const cat = catalogOf(view);
  const lines = Object.entries(cart?.items ?? {}).filter(([item, q]) => q > 0 && cat.has(item))
    .map(([item, qty]) => ({ item, name: cat.get(item).name, qty, cents: cat.get(item).cents }));
  return { lines, count: lines.reduce((s, l) => s + l.qty, 0), total: lines.reduce((s, l) => s + l.qty * l.cents, 0) };
}

function repeatPanel(view, { more = false, rows = 5 } = {}) {
  const last = view.last;
  if (!last?.lines?.length) return "";
  const shown = more ? last.lines : last.lines.slice(0, rows);
  const rest = last.lines.length - shown.length;
  return `<section class="or-repeat" aria-labelledby="or-last"><p class="or-tag" id="or-last">YOUR LAST ORDER · ${tagDate(last.when)}</p>`
    + `<ul class="or-lines">${shown.map((l) => li(l.name, l.qty)).join("")}</ul>`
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

/** The days a type is open, and the times still open on a day: what the two pickers offer. */
export const bookDays = (book, type) => book.types.find((t) => t.type === type)?.days ?? [];
export const bookTimes = (book, date) => (date ? book.times.filter((t) => !book.taken.includes(`${date} ${t.time}`)) : []);
const opt = (value, words, on) => `<option value="${esc(value)}"${on ? " selected" : ""}>${esc(words)}</option>`;

export function bookSection(view, bk = {}) {
  const b = view.book;
  if (!b) return "";
  const call = view.phone ? `call ${esc(view.business)} at <a href="${tel(view.phone)}">${esc(view.phone)}</a>` : `call ${esc(view.business)}`;
  const others = b.mine.filter((m) => m.id !== bk.done?.id);
  const mine = others.length ? `<p class="or-bk-sub">${bk.done ? "Also coming up" : "Coming up"}</p><ul class="or-lines or-booked">${others.map((m) => li(m.type, m.words)).join("")}</ul>` : "";
  let body = "";
  if (bk.done) {
    body = `<div class="or-bk-done" role="status"><p class="or-bk-h">Booked.</p><p class="or-when">${esc(bk.done.type)}, ${esc(bk.done.words)}.</p>`
      + `<p class="or-change">To change it, ${call}.</p></div>`;
  } else if (b.full) {
    body = `<p class="or-when">To book more, ${call}.</p>`;
  } else if (!b.types.length) {
    body = `<p class="or-when">Nothing is open in the next two weeks. To book, ${call}.</p>`;
  } else if (!bk.open) {
    body = `<button type="button" class="or-bk-open" data-book-open>Book a time</button>`;
  } else {
    const type = bk.type ?? b.types[0].type;
    const days = bookDays(b, type), times = bookTimes(b, bk.date);
    body = (b.types.length > 1 ? `<div class="or-bk-types" role="group" aria-label="What to book">${b.types.map((t) =>
      `<button type="button" class="or-bk-type" data-book-type="${esc(t.type)}" aria-pressed="${t.type === type}">${esc(t.type)}</button>`).join("")}</div>` : "")
      + `<label class="or-bk-field"><span>Day</span><select data-book-day>${opt("", "Pick a day", !bk.date)}${days.map((d) => opt(d.date, d.words, d.date === bk.date)).join("")}</select></label>`
      + `<label class="or-bk-field"><span>Time</span><select data-book-time${bk.date ? "" : " disabled"}>${opt("", "Pick a time", !bk.time)}${times.map((t) => opt(t.time, t.words, t.time === bk.time)).join("")}</select></label>`
      + `<label class="or-note"><span>Note (optional)</span><textarea maxlength="500" rows="2" placeholder="Use the side door" data-book-note>${esc(bk.note ?? "")}</textarea></label>`
      + `<button type="button" class="or-bk-go" data-book-go${bk.date && bk.time && !bk.sending ? "" : " disabled"}>${bk.sending ? "Booking…" : "Book it"}</button>`
      + (bk.say ? `<p class="or-say" role="status">${esc(bk.say)}</p>` : "");
  }
  return `<section class="or-book" aria-labelledby="or-book-h"><h2 class="or-tag" id="or-book-h">BOOKINGS</h2>${bk.done ? body + mine : mine + body}</section>`;
}

const stBtn = (act, id, words) => `<button type="button" class="or-bk-type" data-st-act="${act}" data-id="${esc(id)}">${words}</button>`;
export function standingSection(view, sl = {}) {
  const S = view.standing;
  if (!S?.list.length) return "";
  return `<section class="or-book" aria-labelledby="or-st-h"><h2 class="or-tag" id="or-st-h">STANDING ORDERS</h2>${S.list.map((s) => `<div class="or-st"><p class="or-bk-h">${esc(s.words)}</p>`
    + `<ul class="or-lines or-booked">${s.lines.map((l) => li(l.name, l.qty)).join("")}</ul><p class="or-when">${esc(s.says)}</p>`
    + `<div class="or-bk-types">${sl.stop === s.id ? `<p class="or-when">Stop it for good?</p>${stBtn("stop", s.id, "Stop it")}${stBtn("keep", s.id, "Keep it")}`
      : (s.state === "paused" ? stBtn("resume", s.id, "Resume") : (s.next?.skipped ? stBtn("unskip", s.id, "Don't skip") : s.next ? stBtn("skip", s.id, "Skip next") : "") + stBtn("pause", s.id, "Pause"))
        + stBtn("change", s.id, "Change") + stBtn("ask", s.id, "Stop")}</div></div>`).join("")}${sl.say ? `<p class="or-say" role="status">${esc(sl.say)}</p>` : ""}</section>`;
}

export function emailSection(view, em = {}, order = null) {
  const e = view.email;
  if (!e) return "";
  const body = e.on ? `<p class="or-when">${order ? "This order's confirmation and invoice go" : "Confirmations and invoices go"} to ${esc(e.to)}.</p>${order ? "" : `<button type="button" class="or-back" data-em-off>Stop these emails</button>`}`
    : `<label class="or-note"><span>${order ? "Email me this order's confirmation and invoice" : "Your email, for each order's confirmation and invoice (optional)"}</span>`
      + `<input type="email" autocomplete="email" data-em value="${esc(em.value ?? "")}"></label><button type="button" class="or-bk-open" data-em-go${order ? ` data-order="${esc(order)}"` : ""}>${order ? "Send it" : "Save"}</button>`;
  return `<section class="or-book" aria-label="Email">${order ? "" : '<h2 class="or-tag">EMAIL</h2>'}${body}${em.say ? `<p class="or-say" role="status">${esc(em.say)}</p>` : ""}</section>`;
}

/** A standing order set up or changed: when it goes; the usuals below set the amounts, and the bar saves it. */
function standingEditor(view, st) {
  const pick = (every, day, words) => `<button type="button" class="or-bk-type" data-st-every="${every}" data-st-day="${day ?? ""}" aria-pressed="${st.every === every && (every === "delivery" || st.day === day)}">${esc(words)}</button>`;
  return `<section class="or-repeat" aria-labelledby="or-st-e"><p class="or-tag" id="or-st-e">${st.id ? "CHANGE YOUR STANDING ORDER" : "A STANDING ORDER"}</p>`
    + `<p class="or-when">It goes in on its own, at your prices that day. Set the amounts below, then pick when.</p>`
    + `<div class="or-bk-types" role="group" aria-label="When it goes">${pick("delivery", null, "Every delivery day")}${view.standing.days.map((d) => pick("week", d.day, `Every ${d.words}`)).join("")}</div>`
    + (st.say ? `<p class="or-say" role="status">${esc(st.say)}</p>` : "") + `<button type="button" class="or-back" data-st-cancel>Cancel</button></section>`;
}

export function orderScreen(view, cart = { items: {} }, { more = false, rows, search = "", bk = {}, st = null, sl = {}, em = {} } = {}) {
  const q = String(search).trim().toLowerCase();
  const usuals = (view.usuals ?? []).filter((u) => !q || u.name.toLowerCase().includes(q));
  const { count, total } = cartLines(view, cart);
  return `${head(view)}<main class="or-main">${st ? standingEditor(view, st) : repeatPanel(view, { more, rows }) + suggestionLine(view, cart)}`
    + `<section class="or-usuals" aria-labelledby="or-usuals-h"><h2 class="or-tag" id="or-usuals-h">YOUR USUALS</h2>`
    + (view.search ? `<input class="or-search" type="search" placeholder="Find an item" value="${esc(search)}" data-search aria-label="Find an item">` : "")
    + `<ul class="or-list">${usuals.map((u) => usualRow(u, cart?.items?.[u.item] ?? 0)).join("")}</ul></section>${st ? "" : standingSection(view, sl) + bookSection(view, bk) + emailSection(view, em)}</main>`
    + (count ? `<div class="or-bar" role="region" aria-label="Your order"><span>${count} ${count === 1 ? "item" : "items"} · ${money(total)}</span>`
      + (st ? `<button type="button" class="or-bar-go" data-st-save${st.sending ? " disabled" : ""}>${st.sending ? "Saving…" : "Save it"}</button>` : `<button type="button" class="or-bar-go" data-review>Review order</button>`) + `</div>` : "")
    + SEAL;
}

export function reviewScreen(view, cart, { asks = [], sending = false, say = "" } = {}) {
  const { lines, total } = cartLines(view, cart);
  return `${head(view)}<main class="or-main"><section class="or-review" aria-labelledby="or-review-h"><h2 class="or-tag" id="or-review-h">YOUR ORDER</h2>`
    + `<ul class="or-lines">${lines.map((l) => li(l.name, `${l.qty} × ${money(l.cents)}`)).join("")}</ul>`
    + `<p class="or-total">${money(total)}</p><p class="or-when">Arrives ${esc(view.delivery.words)}</p>`
    + `<label class="or-note"><span>Note (optional)</span><textarea maxlength="300" rows="2" placeholder="Leave at the back door" data-note>${esc(cart?.note ?? "")}</textarea></label>`
    + (asks.length ? `<div class="or-asks" role="alert">${asks.map((a) => `<p>${esc(a.say)}</p>`).join("")}`
      + `<div class="or-ask-do"><button type="button" class="or-go" data-yes>Yes, send it</button><button type="button" class="or-back" data-back>Change it</button></div></div>`
      : `<button type="button" class="or-go" data-confirm${sending ? " disabled" : ""}>${sending ? "Sending…" : "Confirm order"}</button>`)
    + (say ? `<p class="or-say" role="status">${esc(say)}</p>` : "")
    + (asks.length ? "" : `<button type="button" class="or-back" data-back>Back</button>`)
    + `</section></main>${SEAL}`;
}

export function doneScreen(done, { view = {}, em = {} } = {}) {
  return `<main class="or-main or-done"><p class="or-tick" aria-hidden="true">✓</p><h1 class="or-done-h">Order placed.</h1>`
    + `<p class="or-done-when">Arrives ${esc(done.delivery.words)}.</p><p class="or-number">ORDER ${esc(done.number)}</p>`
    + (done.phone ? `<p class="or-change">Need to change it? Call ${esc(done.business)} at <a href="${tel(done.phone)}">${esc(done.phone)}</a>.</p>` : "")
    + (view.standing && !view.standing.full ? `<button type="button" class="or-bk-open" data-st-new>Make this a standing order</button>` : "")
    + emailSection(view, em, done.number) + `</main>${SEAL}`;
}

export function callScreen({ business = "your supplier", phone = "", say = "" } = {}) {
  return `<main class="or-main or-done"><h1 class="or-done-h">${esc(say || `Call ${business} to place this order.`)}</h1>`
    + (phone ? `<a class="or-go or-call" href="${tel(phone)}">Call ${esc(phone)}</a>` : "")
    + `</main>${SEAL}`;
}
