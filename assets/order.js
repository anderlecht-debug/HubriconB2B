// The buyer ordering page (docs/build/SPEC.md section 11, task 11b): hubricon.com/order#<link>. A normal
// reorder is two taps, "Repeat last order" then "Confirm order". The link stays after the "#" and is sent in
// the request body only. If anything fails, the buyer sees the distributor's phone number, never an error:
// the name and the number ride in the link itself, so they show even when nothing answers.
import { callScreen, cartLines, doneScreen, orderScreen, reviewScreen } from "/lib/order_page.js";

const root = document.getElementById("order");
const token = decodeURIComponent(location.hash.slice(1));
const fromLink = (() => {
  try { const p = JSON.parse(atob(token.split(".")[0].replace(/-/g, "+").replace(/_/g, "/"))); return { business: p.b || "your supplier", phone: p.p || "" }; }
  catch { return { business: "your supplier", phone: "" }; }
})();

const state = { screen: "loading", view: null, cart: { items: {}, note: "" }, more: false, search: "", asks: [], confirmed: [], sending: false, say: "" };

async function ask(body) {
  const res = await fetch("/api/order", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ t: token, ...body }) });
  return { status: res.status, body: await res.json() };
}

function draw() {
  const s = state;
  if (s.screen === "order") root.innerHTML = orderScreen(s.view, s.cart, { more: s.more, search: s.search });
  else if (s.screen === "review") root.innerHTML = reviewScreen(s.view, s.cart, { asks: s.asks, sending: s.sending, say: s.say });
  else if (s.screen === "done") root.innerHTML = doneScreen(s.done);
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
  if (e.target.matches("[data-search]")) {
    state.search = e.target.value; draw();
    const i = root.querySelector("[data-search]"); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
  }
});
load();
