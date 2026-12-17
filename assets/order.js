// The buyer ordering page (docs/history/SPEC.md section 11; tasks 11b, 15a, 15b): hubricon.com/order#<link>. A reorder
// is two taps. The link stays after the "#" and goes in the request body only. Whatever fails, the buyer sees the
// distributor's phone number, never an error: the name and number ride in the link itself.
import { bookDays, bookTimes, callScreen, cartLines, doneScreen, orderScreen, reviewScreen } from "/lib/order_page.js";

const root = document.getElementById("order");
const token = decodeURIComponent(location.hash.slice(1));
const fromLink = (() => {
  try { const p = JSON.parse(atob(token.split(".")[0].replace(/-/g, "+").replace(/_/g, "/"))); return { business: p.b || "your supplier", phone: p.p || "" }; }
  catch { return { business: "your supplier", phone: "" }; }
})();

const state = { screen: "loading", view: null, cart: { items: {}, note: "" }, more: false, search: "", asks: [], confirmed: [], sending: false, say: "", bk: {}, st: null, sl: {}, em: {} };

async function ask(body) {
  const res = await fetch("/api/order", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ t: token, ...body }) });
  return { status: res.status, body: await res.json() };
}

function draw() {
  const s = state;
  if (s.screen === "order") root.innerHTML = orderScreen(s.view, s.cart, { more: s.more, search: s.search, bk: s.bk, st: s.st, sl: s.sl, em: s.em });
  else if (s.screen === "review") root.innerHTML = reviewScreen(s.view, s.cart, { asks: s.asks, sending: s.sending, say: s.say });
  else if (s.screen === "done") root.innerHTML = doneScreen(s.done, { view: s.view, em: s.em });
  else if (s.screen === "call") root.innerHTML = callScreen(s.call);
  root.dataset.screen = s.screen;
  document.body.classList.toggle("has-bar", s.screen === "order" && cartLines(s.view, s.cart).count > 0);
}

const call = (c) => { state.screen = "call"; state.call = c ?? { ...fromLink, say: `Call ${fromLink.business} to place this order.` }; draw(); };

async function load() {
  if (!token) return call({ say: "Open the ordering link your supplier sent you." });
  try {
    const { body } = await ask({ do: "view" });
    if (body.view) { state.view = body.view; state.screen = "order"; return draw(); }
    call(body.fallback ?? body.closed ?? body.unknown ?? undefined);
  } catch { call(); }
}

async function place() {
  const s = state;
  s.sending = true; s.say = ""; draw();
  try {
    const { status, body } = await ask({ do: "place", lines: cartLines(s.view, s.cart).lines.map(({ item, qty }) => ({ item, qty })), note: s.cart.note, confirmed: s.confirmed });
    s.sending = false;
    if (body.done) { s.done = body.done; s.screen = "done"; window.scrollTo(0, 0); return draw(); }
    if (status === 409 && body.asks) { s.asks = body.asks; if (body.delivery) s.view.delivery = body.delivery; return draw(); }
    if (body.say) { s.say = body.say; return draw(); }
    call(body.fallback ?? body.closed ?? undefined);
  } catch { s.sending = false; call(); }
}

async function book() {
  const k = state.bk, b = state.view.book;
  k.sending = true; k.say = ""; draw();
  try {
    const { body } = await ask({ do: "book", type: k.type ?? b.types[0].type, date: k.date, time: k.time, note: k.note ?? "" });
    k.sending = false;
    if (body.book) state.view.book = body.book;
    if (body.booked) { state.bk = { done: body.booked }; return draw(); }
    const f = body.fallback ?? body.closed;
    k.say = body.say ?? (f ? `${f.say}${f.phone ? ` ${f.phone}.` : ""}` : "");
    if (!bookTimes(state.view.book, k.date).some((t) => t.time === k.time)) k.time = "";
  } catch { k.sending = false; k.say = `Call ${fromLink.business} to book this.${fromLink.phone ? ` ${fromLink.phone}.` : ""}`; }
  draw();
}

// a failure says the number to call
const said = (body) => { const f = body.fallback ?? body.closed; return body.said ?? body.say ?? (f ? `${f.say} ${f.phone}`.trim() : ""); };
async function change(what, body, into) {
  let r;
  try { r = (await ask({ do: what, ...body })).body; } catch { r = { say: `Call ${fromLink.business} to set this up. ${fromLink.phone}` }; }
  if (r[what]) state.view[what] = r[what];
  if (r.said && body.act === "save") { state.st = null; state.cart = { items: {}, note: "" }; window.scrollTo(0, 0); }
  if (what === "email") state.em = { ...(r.said ? {} : state.em), say: said(r) };
  else { into.say = said(r); if (r.said) state.sl = { say: r.said }; }
  if (state.st) state.st.sending = false;
  draw();
}
const fill = (lines) => { state.cart = { items: Object.fromEntries(lines.map((l) => [l.item, l.qty])), note: "" }; state.screen = "order"; window.scrollTo(0, 0); };

root.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  const s = state;
  if (b.hasAttribute("data-repeat")) {
    s.cart.items = Object.fromEntries(s.view.last.lines.map((l) => [l.item, l.qty]));
    s.asks = []; s.confirmed = []; s.screen = "review"; window.scrollTo(0, 0);
  } else if (b.dataset.step) {
    const q = (s.cart.items[b.dataset.item] ?? 0) + Number(b.dataset.step);
    if (q > 0) s.cart.items[b.dataset.item] = Math.min(q, 999); else delete s.cart.items[b.dataset.item];
  } else if (b.dataset.add) {
    s.cart.items[b.dataset.add] = (s.cart.items[b.dataset.add] ?? 0) + 1;
  } else if (b.hasAttribute("data-more")) {
    s.more = true;
  } else if (b.hasAttribute("data-review")) {
    s.asks = []; s.confirmed = []; s.screen = "review"; window.scrollTo(0, 0);
  } else if (b.hasAttribute("data-back")) {
    s.asks = []; s.screen = "order";
  } else if (b.hasAttribute("data-book-open")) {
    s.bk = { open: true, type: s.view.book.types[0].type, date: "", time: "", note: "" };
  } else if (b.dataset.bookType) {
    s.bk.type = b.dataset.bookType; s.bk.say = "";
    if (!bookDays(s.view.book, s.bk.type).some((d) => d.date === s.bk.date)) { s.bk.date = ""; s.bk.time = ""; }
  } else if (b.hasAttribute("data-book-go")) {
    return book();
  } else if (b.hasAttribute("data-st-new")) {
    s.st = { after: s.done.number, every: "delivery", day: null }; fill(s.done.lines);
  } else if (b.dataset.stEvery) {
    s.st.every = b.dataset.stEvery; s.st.day = Number(b.dataset.stDay) || null;
  } else if (b.hasAttribute("data-st-save")) {
    s.st.sending = true; s.st.say = ""; draw();
    return change("standing", { act: "save", id: s.st.id, after: s.st.after, every: s.st.every, day: s.st.day, lines: cartLines(s.view, s.cart).lines.map(({ item, qty }) => ({ item, qty })) }, s.st);
  } else if (b.hasAttribute("data-st-cancel")) {
    s.st = null; s.cart = { items: {}, note: "" };
  } else if (b.dataset.stAct) {
    const { stAct: a, id } = b.dataset;
    if (a === "ask") s.sl = { stop: id }; else if (a === "keep") s.sl = {};
    else if (a === "change") { const x = s.view.standing.list.find((y) => y.id === id); s.st = { id, every: x.every, day: x.day }; fill(x.lines); }
    else { s.sl = {}; return change("standing", { act: a, id }, s.sl); }
  } else if (b.hasAttribute("data-em-go")) {
    return change("email", { email: s.em.value ?? "", order: b.dataset.order });
  } else if (b.hasAttribute("data-em-off")) {
    return change("email", { off: true });
  } else if (b.hasAttribute("data-confirm")) {
    return place();
  } else if (b.hasAttribute("data-yes")) {
    s.confirmed = [...new Set([...s.confirmed, ...s.asks.map((a) => a.key)])]; s.asks = [];
    return place();
  } else return;
  draw();
});
root.addEventListener("input", (e) => {
  if (e.target.matches("[data-note]")) state.cart.note = e.target.value;
  if (e.target.matches("[data-book-note]")) state.bk.note = e.target.value;
  if (e.target.matches("[data-em]")) state.em.value = e.target.value;
  if (e.target.matches("[data-book-day], [data-book-time]")) {
    const k = state.bk;
    if (e.target.matches("[data-book-day]")) { k.date = e.target.value; if (!bookTimes(state.view.book, k.date).some((t) => t.time === k.time)) k.time = ""; }
    else k.time = e.target.value;
    k.say = ""; draw();
  }
  if (e.target.matches("[data-search]")) {
    state.search = e.target.value; draw();
    const i = root.querySelector("[data-search]"); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
  }
});
load();
