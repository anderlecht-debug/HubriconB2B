/**
 * Today's customers as a table (the workspace look, 2026-12-19: Hagen, "build that software side, make it look like
 * Palantir's"): one row a customer, largest first, with what Hubris reads of it: its state in words, its last order,
 * how often it usually orders (lib/rhythm.js, as every screen says it) and its sales over the last twelve months. A name opens the
 * customer's own page, as its branch on the tree does. Read from the same tree the drawing is (lib/tree_data.js), so
 * the two never disagree; nothing in it is told by colour alone.
 *
 * The buttons above it show one state at a time, each with what those customers bought in the last twelve months. Every
 * row is in the page: data-show says which are seen (assets/owner.css), and assets/owner-today.js changes it.
 *
 *   customersTable(tree) -> the card's HTML, or "" with no customers
 *
 * Loaded by the browser with lib/owner_page.js, so it imports nothing.
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const STATE_SAID = { healthy: "On time", slipping: "Gone quiet", lost: "Stopped ordering", "won back": "Came back", won_back: "Came back" };
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayShort = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso)) ? `${MONTH[+String(iso).slice(5, 7) - 1]} ${+String(iso).slice(8, 10)}, ${String(iso).slice(0, 4)}` : "");
const money = (c) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
/** The largest shown before "See all". */
export const TOP = 12;
const SHOWS = [["slipping", "gone quiet"], ["lost", "stopped ordering"], ["won_back", "came back"]];
const stateOf = (a) => (a.state === "won back" ? "won_back" : a.state);

/** Why a customer is said to have gone quiet: how long it has been, beside its usual, or beside the longest before where it has none. */
function why(a, asOf) {
  if (a.state !== "slipping" || !(a.gap || a.longest)) return "";
  const since = Math.round((Date.parse(asOf) - Date.parse(a.last)) / 86400000);
  return `${since} days since the last, ${a.gap ? `usually every ${Math.round(a.gap)}` : `the longest before was ${a.longest}`}`;
}

export function customersTable(tree) {
  const accounts = [...(tree?.accounts ?? [])].sort((a, b) => b.yearCents - a.yearCents);
  if (!accounts.length) return "";
  const all = accounts.length.toLocaleString("en-US");
  const groups = SHOWS.map(([k, words]) => { const of = accounts.filter((a) => stateOf(a) === k); return { k, words, n: of.length, cents: of.reduce((s, a) => s + a.yearCents, 0) }; }).filter((g) => g.n);
  const pick = (k, words) => `<button type="button" class="ws-btn" data-customers-show="${k}" aria-pressed="${k === "top"}">${words}</button>`;
  const picks = groups.length ? `<div class="cu-picks" role="group" aria-label="Which customers to show">${pick("top", `All ${all}`)}${groups.map((g) => pick(g.k, `<b>${g.n}</b> ${g.words}`)).join("")}</div>` : "";
  const says = groups.map((g) => `<p class="cu-says" data-of="${g.k}">${g.n === 1 ? "This customer" : `These ${g.n}`} bought ${money(g.cents)} from you in the last 12 months.${g.k === "slipping" ? " Largest first: the ones to call." : ""}</p>`).join("");
  const rows = accounts.map((a, i) => { const w = why(a, tree.asOf); return `<tr data-state="${esc(stateOf(a))}"${i >= TOP ? " data-past" : ""}><th scope="row"><a href="${esc(a.page ?? `#business?${new URLSearchParams({ thing: "customer", key: a.name })}`)}">${esc(a.name)}</a></th>`
    + `<td><span class="ws-state">${esc(a.state === "healthy" && !a.gap ? (a.longest ? "No steady pace" : "Too few orders to say") : STATE_SAID[a.state] ?? a.state)}</span>${w ? ` <span class="cu-why">${esc(w)}</span>` : ""}</td><td>${esc(dayShort(a.last))}</td>`
    + `<td>${a.gap ? `${esc(String(Math.round(a.gap)))} days` : ""}</td><td class="ws-num">${money(a.yearCents)}</td></tr>`; }).join("");
  return `<section class="ws-card ws-customers" data-customers data-show="top" aria-labelledby="ws-customers-h"><header class="ws-card-h"><h2 class="ws-label" id="ws-customers-h">Customers · ${all}</h2>${picks}</header>${says}`
    + `<table class="ws-table"><thead><tr><th scope="col">Customer</th><th scope="col">State</th><th scope="col">Last order</th><th scope="col">Usually every</th>`
    + `<th scope="col" class="ws-num">Last 12 months</th></tr></thead><tbody>${rows}</tbody></table>`
    + (accounts.length > TOP ? `<p class="cu-more"><button type="button" class="ws-btn" data-customers-show="all">See all ${all} customers</button></p>` : "") + `</section>`;
}
