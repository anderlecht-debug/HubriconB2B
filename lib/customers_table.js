/**
 * Their customers as a table (the workspace look, 2026-12-19: Hagen, "build that software side, make it look like
 * Palantir's"): one row a customer, largest first, with its last order and its sales over the last twelve months. A name opens the
 * customer's own page, as its branch on the tree does. Read from the same tree the drawing is (lib/tree_data.js), so
 * the two never disagree. Nothing here judges how a customer orders (docs/build/GAPS.md).
 *
 * Every row is in the page: data-show says which are seen (assets/owner.css), and assets/owner-today.js changes it.
 *
 *   customersTable(tree) -> the card's HTML, or "" with no customers
 *
 * Loaded by the browser with lib/owner_page.js, so it imports nothing.
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayShort = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso)) ? `${MONTH[+String(iso).slice(5, 7) - 1]} ${+String(iso).slice(8, 10)}, ${String(iso).slice(0, 4)}` : "");
const money = (c) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
/** The largest shown before "See all". */
export const TOP = 12;

export function customersTable(tree) {
  const accounts = [...(tree?.accounts ?? [])].sort((a, b) => b.yearCents - a.yearCents);
  if (!accounts.length) return "";
  const all = accounts.length.toLocaleString("en-US");
  const rows = accounts.map((a, i) => `<tr${i >= TOP ? " data-past" : ""}><th scope="row"><a href="${esc(a.page ?? `#business?${new URLSearchParams({ thing: "customer", key: a.name })}`)}">${esc(a.name)}</a></th>`
    + `<td>${esc(dayShort(a.last))}</td><td class="ws-num">${money(a.yearCents)}</td></tr>`).join("");
  return `<section class="ws-card ws-customers" data-customers data-show="top" aria-labelledby="ws-customers-h"><header class="ws-card-h"><h2 class="ws-label" id="ws-customers-h">Customers who have ordered · ${all}</h2></header>`
    + `<table class="ws-table"><thead><tr><th scope="col">Customer</th><th scope="col">Last order</th>`
    + `<th scope="col" class="ws-num">Last 12 months</th></tr></thead><tbody>${rows}</tbody></table>`
    + (accounts.length > TOP ? `<p class="cu-more"><button type="button" class="ws-btn" data-customers-show="all">See all ${all} customers</button></p>` : "") + `</section>`;
}
