/**
 * The free order page a cold text points to: hubricon.com/order/<business-slug> (vercel.json rewrites it to
 * order-sample.html). The page carries the business's name, read from the slug alone, on the buyer ordering page's own
 * screens (lib/order_page.js), with sample items, and says so on the page: no lead's data is stored or sent, and a
 * confirmed order goes nowhere. It says what it is: their name on a working order page, items to be swapped for
 * theirs when they say yes. The slug is made as the pay link's is (lib/demo.js paySlug).
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** "trinity-ceramic-supply" → "Trinity Ceramic Supply"; anything that is not a slug names nobody (""). */
export function businessOfSlug(slug) {
  const s = String(slug ?? "").trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) || s.length > 60) return "";
  return s.split("-").map((w) => (w === "and" ? w : w[0].toUpperCase() + w.slice(1))).join(" ");
}

/** The slug in a path: /order/trinity-ceramic-supply (a trailing slash or a query is fine). */
export const slugOfPath = (path) => (String(path ?? "").match(/^\/order\/([^/?#]+)\/?$/)?.[1] ?? "");

export const SAMPLE_ACCOUNT = "A sample buyer";
export const SAMPLE_ITEMS = [
  { item: "s1", name: "Your best seller", cents: 4800 },
  { item: "s2", name: "Your second best seller", cents: 3250 },
  { item: "s3", name: "A weekly restock item", cents: 1875 },
  { item: "s4", name: "A bulk case", cents: 12600 },
  { item: "s5", name: "A small add-on", cents: 650 },
];

/** The order page's view, as lib/order_page.js draws it, with the business's name and the sample items. */
export function sampleView(business) {
  const name = business || "Your business";
  return {
    business: name,
    account: SAMPLE_ACCOUNT,
    usuals: SAMPLE_ITEMS.map((u) => ({ ...u })),
    delivery: { words: "on your next delivery day" },
  };
}

/** What the page is, said over it: their name, sample items, and what happens when they say yes. */
export function sampleBanner(business) {
  const name = esc(business || "your business");
  return `<aside class="or-repeat" aria-label="About this page"><p class="or-tag">AN ORDER PAGE FOR ${name.toUpperCase()}</p>`
    + `<p class="or-when">This is your order page. The items on it are samples. Tap + on a few, then Review order, to see what your buyers would do.</p>`
    + `<p class="or-when">Say yes, and we put your real items and prices on it.</p>`
    + `<p class="or-bk-types"><a class="btn" href="/start">See my numbers <span class="arrow">→</span></a><a class="btn-ghost" href="/book">Book a Meet</a></p></aside>`;
}

/** After Confirm: the order the sample made, and that nothing was sent. */
export function sampleDone(business, lines) {
  const name = esc(business || "your business");
  const rows = (lines ?? []).map((l) => `<li><span>${esc(l.name)}</span><span class="or-q">${esc(String(l.qty))}</span></li>`).join("");
  return `<main class="or-main or-done"><h1 class="or-done-h">That's a whole order.</h1>`
    + `<p class="or-done-when">With this page live, ${name} would get it typed and priced:</p>`
    + (rows ? `<ul class="or-lines">${rows}</ul>` : "")
    + `<p class="or-done-when">This one was a sample, so nothing was sent.</p>`
    + `<p class="or-bk-types"><a class="btn" href="/start">See my numbers <span class="arrow">→</span></a><a class="btn-ghost" href="/book">Book a Meet</a></p></main>`;
}
