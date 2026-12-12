/**
 * The buyer ordering page's screens (docs/build/SPEC.md section 11; tasks 11b, 15a, 15b) as HTML strings, so the
 * browser (assets/order.js) and the tests draw the same thing: one column for a phone in a hurry, the reorder first,
 * no menu, no account, nothing to sign up for. orderScreen: the header, the repeat panel, the one suggestion, the
 * usuals, the bar once anything is in the order, then standingSection (skip, pause, change or stop each standing
 * order), bookSection (book a time) and emailSection (where confirmations and invoices go); with st, the editor of a
 * standing order instead. reviewScreen asks and confirms; doneScreen offers a standing order and the email;
 * callScreen is the fallback, never an error. Every price is the one the route sent: the account's own.
 * Every item carries a picture of how it comes (a jug, a pail, a sack, a box), drawn from the pack words in its own
 * name, so a distributor of chemicals, steel or food gets them with nothing to upload (the founder, 2026-12-11).
 */
export const money = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Mon 23 Nov", for the repeat panel's tag. */
export const tagDate = (iso) => { const d = new Date(`${iso}T00:00:00Z`); return `${SHORT_DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${SHORT_MONTHS[d.getUTCMonth()]}`; };
// How an item comes, drawn in one line weight on a 32 grid. The first rule its name meets picks the picture; a box is
// what anything else ships in.
const PICS = {
  box: "M16 4.5 27 10v12l-11 5.5L5 22V10zM5 10l11 5.5L27 10M16 15.5v12M10.5 7.25l11 5.5v4",
  jug: "M13 3.5h5.5V7H13zM13 7h5.5l5.5 5.5V26a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V12.5C8 9.5 10 8 13 7zM11.5 13H15v5.5h-3.5zM8 22h16",
  can: "M7.5 8.5a8.5 3.5 0 0 1 17 0 8.5 3.5 0 0 1-17 0zM7.5 8.5v15a8.5 3.5 0 0 0 17 0v-15M7.5 13.5a8.5 3.5 0 0 0 17 0M7.5 19.5a8.5 3.5 0 0 0 17 0",
  sack: "M11.5 4h9l-2 4.5c4.5 2.5 7 7.5 7 12 0 4.5-3 7.5-7 7.5h-5c-4 0-7-3-7-7.5 0-4.5 2.5-9.5 7-12zM13 8.5h6M12.5 17.5h7M12.5 21.5h7",
  eggs: "M11 5.5c2.8 0 4.5 4 4.5 6.8a4.5 4.5 0 0 1-9 0c0-2.8 1.7-6.8 4.5-6.8zM21 5.5c2.8 0 4.5 4 4.5 6.8a4.5 4.5 0 0 1-9 0c0-2.8 1.7-6.8 4.5-6.8zM3.5 18.5h25l-2.5 8h-20zM11.5 18.5v8M20.5 18.5v8",
  stack: "M4.5 11a11.5 4.5 0 0 1 23 0 11.5 4.5 0 0 1-23 0zM4.5 11v10a11.5 4.5 0 0 0 23 0V11M4.5 16a11.5 4.5 0 0 0 23 0",
  pail: "M7 12a9 3.5 0 0 1 18 0 9 3.5 0 0 1-18 0zM7 12l2 13.5a7 2.8 0 0 0 14 0L25 12M7 12C7 0 25 0 25 12M7.7 17a8.4 3.2 0 0 0 16.6 0",
  keg: "M10 4.5h12M10 27.5h12M10 4.5c-3.5 6-3.5 17 0 23M22 4.5c3.5 6 3.5 17 0 23M7.7 12h16.6M7.7 20h16.6",
  bottle: "M13.5 3.5h5v5l3 4.5V26a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2V13l3-4.5zM13.5 6.5h5M10.5 17h11M10.5 23h11",
  roll: "M7 9.5a9 4 0 0 1 18 0 9 4 0 0 1-18 0zM13 9.5a3 1.3 0 0 1 6 0 3 1.3 0 0 1-6 0zM7 9.5v13a9 4 0 0 0 18 0v-13M25 16.5h3.5v9",
  bars: "M4.6 19.6 19.6 4.6a2 2 0 0 1 2.8 2.8L7.4 22.4a2 2 0 0 1-2.8-2.8zM9.6 24.6 24.6 9.6a2 2 0 0 1 2.8 2.8L12.4 27.4a2 2 0 0 1-2.8-2.8z",
  sheets: "M16 6.5 28 12l-12 5.5L4 12zM4 16.5 16 22l12-5.5M4 21l12 5.5L28 21",
  part: "M16 3.5 26.8 9.75v12.5L16 28.5 5.2 22.25V9.75zM16 11a5 5 0 1 0 0 10 5 5 0 0 0 0-10z",
  shirt: "M12 5 5 9l2.5 5 3.5-1.5V27h10V12.5l3.5 1.5L27 9l-7-4c-1 2.5-7 2.5-8 0z",
};
const PACKS = [
  ["eggs", /\begg/], ["stack", /tortilla|\blids?\b|wheels\b|\bpans\b/], ["keg", /\bkegs?\b|\bbbl\b|\bdrums?\b/],
  ["pail", /\bpails?\b|(^|[^.\d])5 gal\b/], ["jug", /\bjugs?\b|\bgal\b|\bqt\b/], ["can", /#10|\bcans?\b/],
  ["part", /\b(nut|bolt|valve|flange|bearing|bushing|fitting|coupling|hinge|clamp|bracket)s?\b/],
  ["roll", /\brolls?\b|\bspools?\b|\bfilm\b|\bcables\b|\bhoses?\b|\bwire,/], ["bottle", /\bbottles?\b|\brefills?\b|\d l\b/],
  ["sheets", /\bsheets?\b|\bplate\b|plywood|\breams?\b|4x8/], ["bars", /\b(bar|rod|pipe|tubing|conduit|post|picket|shaft)s?\b/], ["box", /\bbox(es)?\b/], ["sack", /\blb\b|\bsacks?\b/],
  ["shirt", /shirts?\b|\bpolos?\b|\bjeans\b|\bdress(es)?\b|\bknit\b|leggings|cardigans?|\bgowns?\b/],
];
/** Which picture an item's name draws: the pack it comes in, or a box. */
export const packOf = (name) => PACKS.find(([, re]) => re.test(String(name ?? "").toLowerCase()))?.[0] ?? "box";
// a photo where the view brings one (the hero's phone, scripts/pages-v2.mjs); a client's own page draws its pack
const pic = (name, src) => src ? `<span class="or-pic or-photo" aria-hidden="true"><img src="${esc(src)}" alt="" width="64" height="64" loading="lazy"></span>`
  : `<span class="or-pic" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="${PICS[packOf(name)]}"/></svg></span>`;
const ph = (view, it) => view?.photos?.[it];
const li = (a, b) => `<li><span>${esc(a)}</span><span class="or-q">${esc(b)}</span></li>`;
/** An item's line: its picture, its name, how many. */
const item = (name, q, src) => `<li>${pic(name, src)}<span>${esc(name)}</span><span class="or-q">${esc(q)}</span></li>`;
const tel = (p) => `tel:${String(p).replace(/[^\d+]/g, "")}`;

const SEAL = `<footer class="or-foot"><span class="or-seal"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M13 12h5a2 2 0 0 1 2 2v15.5h24V14a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v36a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V34.5H20V50a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V14a2 2 0 0 1 2-2z" fill="currentColor"/><circle cx="36" cy="32" r="7.5" fill="currentColor"/></svg>Hubricon</span></footer>`;

const head = (view) => `<header class="or-head"><h1 class="or-biz">${esc(view.business)}</h1><p class="or-for">Order for ${esc(view.account)}</p></header>`;

export { esc };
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
  return `<section class="or-repeat" aria-labelledby="or-last"><p class="or-tag" id="or-last">Your last order · ${tagDate(last.when)}</p>`
    + `<ul class="or-lines">${shown.map((l) => item(l.name, `× ${l.qty}`, ph(view, l.item))).join("")}</ul>`
    + (rest > 0 ? `<button type="button" class="or-more" data-more>and ${rest} more</button>` : "")
    + `<p class="or-total">${money(last.total)}</p><p class="or-when">Arrives ${esc(view.delivery.words)}</p>`
    + `<button type="button" class="or-go" data-repeat>Repeat last order</button></section>`;
}

function suggestionLine(view, cart) {
  const s = view.suggestion;
  if (!s) return "";
  const added = (cart?.items?.[s.item] ?? 0) > 0;
  return `<p class="or-suggest">${pic(s.name, ph(view, s.item))}<span class="or-suggest-t">${esc(s.says)} <span class="or-suggest-p">${esc(s.name)}, ${money(s.cents)}.</span></span>`
    + (added ? `<span class="or-added">Added</span>` : `<button type="button" class="or-add" data-add="${esc(s.item)}">Add</button>`) + `</p>`;
}

function usualRow(u, qty, src) {
  return `<li class="or-usual" data-row="${esc(u.item)}">${pic(u.name, src)}<div class="or-u-name"><span>${esc(u.name)}</span><span class="or-u-price">${money(u.cents)}</span></div>`
    + `<div class="or-step">` + (qty ? `<button type="button" class="or-pm" data-step="-1" data-item="${esc(u.item)}" aria-label="One fewer ${esc(u.name)}">−</button>`
      + `<span class="or-n" aria-live="polite">${qty}</span>` : "")
    + `<button type="button" class="or-pm or-plus" data-step="1" data-item="${esc(u.item)}" aria-label="One more ${esc(u.name)}">+</button></div></li>`;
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
  return `<section class="or-book" aria-labelledby="or-book-h"><h2 class="or-tag" id="or-book-h">Bookings</h2>${bk.done ? body + mine : mine + body}</section>`;
}

const stBtn = (act, id, words) => `<button type="button" class="or-bk-type" data-st-act="${act}" data-id="${esc(id)}">${words}</button>`;
export function standingSection(view, sl = {}) {
  const S = view.standing;
  if (!S?.list.length) return "";
  return `<section class="or-book" aria-labelledby="or-st-h"><h2 class="or-tag" id="or-st-h">Standing orders</h2>${S.list.map((s) => `<div class="or-st"><p class="or-bk-h">${esc(s.words)}</p>`
    + `<ul class="or-lines or-booked">${s.lines.map((l) => li(l.name, `× ${l.qty}`)).join("")}</ul><p class="or-when">${esc(s.says)}</p>`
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
  return `<section class="or-repeat" aria-labelledby="or-st-e"><p class="or-tag" id="or-st-e">${st.id ? "Change your standing order" : "A standing order"}</p>`
    + `<p class="or-when">It goes in on its own, at your prices that day. Set the amounts below, then pick when.</p>`
    + `<div class="or-bk-types" role="group" aria-label="When it goes">${pick("delivery", null, "Every delivery day")}${view.standing.days.map((d) => pick("week", d.day, `Every ${d.words}`)).join("")}</div>`
    + (st.say ? `<p class="or-say" role="status">${esc(st.say)}</p>` : "") + `<button type="button" class="or-back" data-st-cancel>Cancel</button></section>`;
}

export function orderScreen(view, cart = { items: {} }, { more = false, rows, search = "", bk = {}, st = null, sl = {}, em = {} } = {}) {
  const q = String(search).trim().toLowerCase();
  const usuals = (view.usuals ?? []).filter((u) => !q || u.name.toLowerCase().includes(q));
  const { count, total } = cartLines(view, cart);
  return `${head(view)}<main class="or-main">${st ? standingEditor(view, st) : repeatPanel(view, { more, rows }) + suggestionLine(view, cart)}`
    + `<section class="or-usuals" aria-labelledby="or-usuals-h"><h2 class="or-tag" id="or-usuals-h">Your usuals</h2>`
    + (view.search ? `<input class="or-search" type="search" placeholder="Find an item" value="${esc(search)}" data-search aria-label="Find an item">` : "")
    + `<ul class="or-list">${usuals.map((u) => usualRow(u, cart?.items?.[u.item] ?? 0, ph(view, u.item))).join("")}</ul></section>${st ? "" : standingSection(view, sl) + bookSection(view, bk) + emailSection(view, em)}</main>`
    + (count ? `<div class="or-bar" role="region" aria-label="Your order"><span>${count} ${count === 1 ? "item" : "items"} · ${money(total)}</span>`
      + (st ? `<button type="button" class="or-bar-go" data-st-save${st.sending ? " disabled" : ""}>${st.sending ? "Saving…" : "Save it"}</button>` : `<button type="button" class="or-bar-go" data-review>Review order</button>`) + `</div>` : "")
    + SEAL;
}

export function reviewScreen(view, cart, { asks = [], sending = false, say = "" } = {}) {
  const { lines, total } = cartLines(view, cart);
  return `${head(view)}<main class="or-main"><section class="or-review" aria-labelledby="or-review-h"><h2 class="or-tag" id="or-review-h">Your order</h2>`
    + `<ul class="or-lines">${lines.map((l) => item(l.name, `${l.qty} × ${money(l.cents)}`, ph(view, l.item))).join("")}</ul>`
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
    + `<p class="or-done-when">Arrives ${esc(done.delivery.words)}.</p><p class="or-number">Order ${esc(done.number)}</p>`
    + (done.phone ? `<p class="or-change">Need to change it? Call ${esc(done.business)} at <a href="${tel(done.phone)}">${esc(done.phone)}</a>.</p>` : "")
    + (view.standing && !view.standing.full ? `<button type="button" class="or-bk-open" data-st-new>Make this a standing order</button>` : "")
    + emailSection(view, em, done.number) + `</main>${SEAL}`;
}

export function callScreen({ business = "your supplier", phone = "", say = "" } = {}) {
  return `<main class="or-main or-done"><h1 class="or-done-h">${esc(say || `Call ${business} to place this order.`)}</h1>`
    + (phone ? `<a class="or-go or-call" href="${tel(phone)}">Call ${esc(phone)}</a>` : "")
    + `</main>${SEAL}`;
}
