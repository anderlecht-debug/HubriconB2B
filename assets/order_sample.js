// The free order page a cold text points to (lib/order_sample.js): hubricon.com/order/<business-slug>. It draws the
// buyer ordering page's own screens with the business's name and sample items; Confirm shows the order and sends
// nothing. Nothing here talks to the server.
import { cartLines, orderScreen, reviewScreen } from "/lib/order_page.js";
import { businessOfSlug, sampleBanner, sampleDone, sampleView, slugOfPath } from "/lib/order_sample.js";

const root = document.getElementById("order");
const business = businessOfSlug(decodeURIComponent(slugOfPath(location.pathname)));
if (business) document.title = `${business}: order page`;
const view = sampleView(business);
const state = { screen: "order", cart: { items: {}, note: "" } };

function draw() {
  const s = state;
  let html = "";
  if (s.screen === "order") html = orderScreen(view, s.cart).replace('<main class="or-main">', `<main class="or-main">${sampleBanner(business)}`);
  else if (s.screen === "review") html = reviewScreen(view, s.cart);
  else html = sampleDone(business, cartLines(view, s.cart).lines);
  root.innerHTML = html;
  root.dataset.screen = s.screen;
  document.body.classList.toggle("has-bar", s.screen === "order" && cartLines(view, s.cart).count > 0);
}

root.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const s = state;
  if (b.dataset.step) {
    const k = b.dataset.item;
    s.cart.items[k] = Math.max(0, (s.cart.items[k] ?? 0) + Number(b.dataset.step));
  } else if (b.hasAttribute("data-review")) { s.screen = "review"; window.scrollTo(0, 0); }
  else if (b.hasAttribute("data-back")) s.screen = "order";
  else if (b.hasAttribute("data-confirm")) { s.screen = "done"; window.scrollTo(0, 0); }
  else return;
  draw();
});
root.addEventListener("input", (e) => { if (e.target.matches("[data-note]")) state.cart.note = e.target.value; });

draw();
