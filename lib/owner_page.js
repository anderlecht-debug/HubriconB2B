/**
 * The owner app's markup (docs/history/SPEC.md section 10, task 7a): the frame every room shares and the
 * rooms, as pure functions of lib/owner.js's view. The browser (assets/owner-app.js) and the still
 * frames (scripts/owner-still.mjs) draw the same thing from the same view.
 *
 *   ownerPage(view, { room, width, height, phone }) -> the app's markup
 *
 * Two tabs (Hagen, 2026-12-19, "Yes." to "Today, for what's happening, and Built, for what Hubris has made for the
 * business"), along the top bar (docs/build/FDE.md, "What the signed-in screen shows"): Today (what needs the owner,
 * the month's line, their own lists due today, what is running low, then the tree at the foot) and Built (the gaps they
 * named, the lists they keep with the day each was kept and whose words it came from, the lists ready for them to keep,
 * one line offering their own AI, and what each has brought in). Settings (their AI, their files, their rules, their
 * plan) sits behind the person's initial, in the company menu. The bar lists only
 * those (lib/owner.js ROOMS and MENU), so nothing leads nowhere. There is no Ask bar; nothing in the app needs an AI
 * (Hagen, 2026-12-13: "Works without AI; the owner's AI amplifies").
 * Until the owner opens Today the app is the one setup screen (section 10.1, task 7b, redrawn
 * 2026-12-09): the welcome, the three steps and what Hubris built, with no tabs, since no room is open yet.
 */
import { RESULTS } from "./results.js";
import { drawBranch, drawTapestry, levelAt, treeList } from "./tree.js";
import { rosette } from "./rosette.js";
import { NO_RANGE } from "./rules.js";
import { LABEL as MCP_LABEL, UNDER as MCP_UNDER } from "./owner_mcp_words.js";
import { hubrisState } from "./hubris_state.js";
import { fold } from "./ontology.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** The Range H (BRAND.md): Hubris's mark, inside its ring in the top bar. */
export const MARK = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 11a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v14h14V11a3 3 0 0 1 3-3h5.3a3 3 0 0 1 2.6 1.5l11.6 21a3 3 0 0 1 0 2.9L47.9 54.5a3 3 0 0 1-2.6 1.5H40a3 3 0 0 1-3-3V39H23v14a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3z" fill="currentColor"/></svg>`;

/** The first letter of a name, for the person's initial in the top bar. */
const initialOf = (name) => (String(name ?? "").trim().match(/\p{L}|\p{N}/u)?.[0] ?? "").toUpperCase();

/**
 * The top bar every room shares (docs/build/FDE.md, "What the signed-in screen shows", 2026-12-18): on the left
 * Hubris's mark in its ring, with the count of what waits for a yes on the ring, the company's own Hubris by name
 * ("Henderson Supply · Hubris") and its state in words (lib/hubris_state.js); then the three tabs (lib/owner.js
 * ROOMS, along the bottom on a phone); on the right the person's name and initial, which open the company menu
 * (Settings, and signing out). In setup, before the tree is open, only the mark and the name: no tab leads anywhere
 * yet. The ring keeps the pulse's class, so it breathes at rest and rings once when Hubris acts (lib/motion.js,
 * lib/tree_events.js), and what Hubris has just sent is said once in place of the state (task 16b).
 */
export function topBar(view, room = null) {
  const st = hubrisState(view);
  const mark = `<span class="ow-pulse ow-ring is-${st.key}" role="img" aria-label="${esc(`Hubris: ${st.words}`)}">${MARK}`
    + (st.count ? `<b class="ow-count" aria-hidden="true">${st.count}</b>` : "") + `</span>`;
  const hub = `<div class="ow-hub">${mark}<div class="ow-hub-w"><p class="ow-business">${esc(view.business)}<span class="ow-hub-n"> · Hubris</span></p>`
    + `<span class="ow-acted" role="status" aria-live="polite" data-acted></span><p class="ow-state" data-state-said>${esc(st.words)}</p></div></div>`;
  if (view.state === "setup" || !room) return `<header class="ow-top">${hub}</header>`;
  return `<header class="ow-top">${hub}${tabs(view, room)}${companyMenu(view, room)}</header>`;
}

/** The two tabs. An account's page is Today's tree zoomed in, so Today stays marked while one is open; Your business opens from Built, so Built does. */
export function tabs(view, room) {
  const here = room === "account" ? "home" : room === "business" ? "built" : room;
  return `<nav class="ow-tabs" aria-label="Rooms">${view.rooms.map((r) => `<a class="ow-tab${r.key === here ? " is-here" : ""}" href="#${r.key}" data-room="${r.key}"`
    + `${r.key === here ? ' aria-current="page"' : ""}>${esc(r.name)}</a>`).join("")}</nav>`;
}

/**
 * The company menu, behind the person's initial: what sits outside the three tabs (lib/owner.js MENU: Settings for
 * now; people and connections join it as they are built), then signing out. Nothing in it leads nowhere.
 */
export function companyMenu(view, room) {
  const who = view.person ? esc(view.person) : "";
  const initial = esc(initialOf(view.person) || initialOf(view.business) || "H");
  const items = (view.menu ?? []).map((m) => `<li><a class="ow-menu-i${m.key === room ? " is-here" : ""}" href="#${m.key}" data-room="${m.key}"${m.key === room ? ' aria-current="page"' : ""}>`
    + `<b>${esc(m.name)}</b><span>${esc(m.says)}</span></a></li>`).join("");
  return `<details class="ow-menu" data-menu><summary class="ow-me" aria-label="${esc(`${view.person ? `${view.person}, ` : ""}${view.business}: the menu`)}">`
    + (who ? `<span class="ow-me-n">${who}</span>` : "") + `<span class="ow-initial${room === "wiring" ? " is-here" : ""}" aria-hidden="true">${initial}</span></summary>`
    + `<div class="ow-menu-b"><p class="ow-menu-h">${esc(view.business)}</p><ul class="ow-menu-l">${items}</ul>`
    + `<button type="button" class="ow-menu-out" data-sign-out>Sign out</button></div></details>`;
}

/** The one action each state gets: the late account, or a file to send. */
function action(a) {
  if (!a) return "";
  if (a.kind === "room") return `<a class="ow-action" href="#${esc(a.room)}">${esc(a.label)}</a>`;
  if (a.kind === "account") return `<a class="ow-action" href="#account=${esc(encodeURIComponent(a.account))}">${esc(a.label)}</a>`;
  return `<label class="ow-action"><input type="file" accept=".csv,.txt,text/csv,text/plain" data-upload hidden><span>${esc(a.label)}</span></label>`;
}

/**
 * Today, read top to bottom as the owner's ten seconds, one minute and full detail: the greeting and the state's
 * sentence; what needs them, each with Yes and Not now (its reason opens in place); one line for the month; their own
 * lists due today; what is running low; then, at the foot, the tree of their customers. What Hubris built is its own tab.
 */
export function home(view, { width = 1120, height = 780, phone = false } = {}) {
  const level = levelAt(1, { phone });
  const svg = drawTapestry(view.tree, { level, width, height, phone });
  const accounts = view.tree.accounts;
  return `<section class="ow-home" data-state="${view.state}">`
    + `<div class="ow-head"><h1 class="ow-greeting">${esc(view.greeting)}</h1>`
    + `<p class="ow-line" data-live>${esc(view.line)}</p>${action(view.action)}<p class="ow-said" role="status" aria-live="polite" data-said></p></div>`
    + waitingMoves(view.calls)
    + monthLine(view.month)
    + (ownCard(view.own) || readyCard(view.yours))
    + stockCard(view.stock)
    + customersTable(view.tree)
    + (accounts.length ? camera() : "")
    + `<figure class="ow-tree" data-drop data-tree data-w="${width}" data-h="${height}"${phone ? " data-phone" : ""}>${svg}${accounts.length ? treeList(view.tree) : ""}</figure></section>`;
}

const STATE_SAID = { healthy: "On rhythm", slipping: "Slipping", lost: "Stopped ordering", "won back": "Came back", won_back: "Came back" };
const SHORT_MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayShort = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso)) ? `${SHORT_MONTH[+String(iso).slice(5, 7) - 1]} ${+String(iso).slice(8, 10)}, ${String(iso).slice(0, 4)}` : "");

/**
 * Today's customers as a table (the workspace look, 2026-12-19: Hagen, "build that software side, make it look like
 * Palantir's"): one row a customer, largest first, with what Hubris reads of it: its state in words, its last order,
 * how often it usually orders, its sales over the last twelve months and, where any were made, the calls made about it. A name opens the
 * customer's own page, as its branch on the tree does. Read from the same tree the drawing is (lib/tree_data.js), so
 * the two never disagree; nothing in it is told by colour alone.
 */
export function customersTable(tree) {
  const accounts = [...(tree?.accounts ?? [])].sort((a, b) => b.yearCents - a.yearCents);
  if (!accounts.length) return "";
  const money = (c) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
  const count = (k) => accounts.filter((a) => a.state === k).length;
  const sum = [["slipping", "slipping"], ["lost", "stopped ordering"]].map(([k, w]) => (count(k) ? `${count(k)} ${w}` : null)).filter(Boolean).join(" · ");
  // the calls made about each, a column only where any was made: Hubris makes no move of its own now (lib/agent.js OWN_MOVES)
  const called = accounts.some((a) => a.calls?.length);
  const rows = accounts.map((a) => `<tr data-state="${esc(a.state)}"><th scope="row"><a href="#account=${esc(encodeURIComponent(a.name))}">${esc(a.name)}</a></th>`
    + `<td><span class="ws-state">${esc(STATE_SAID[a.state] ?? a.state)}</span></td><td>${esc(dayShort(a.last))}</td>`
    + `<td>${a.gap ? `${esc(String(Math.round(a.gap)))} days` : ""}</td><td class="ws-num">${money(a.yearCents)}</td>${called ? `<td class="ws-num">${a.calls?.length ? a.calls.length : ""}</td>` : ""}</tr>`).join("");
  return `<section class="ws-card ws-customers" aria-labelledby="ws-customers-h"><header class="ws-card-h"><h2 class="ws-label" id="ws-customers-h">Customers</h2>`
    + `<p class="ws-label ws-count">${accounts.length}${sum ? ` · ${esc(sum)}` : ""}</p></header>`
    + `<div class="ws-scroll"><table class="ws-table"><thead><tr><th scope="col">Customer</th><th scope="col">State</th><th scope="col">Last order</th><th scope="col">Usually every</th>`
    + `<th scope="col" class="ws-num">Last 12 months</th>${called ? '<th scope="col" class="ws-num">Calls</th>' : ""}</tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

/**
 * Today's one line for the month (lib/owner_month.js): the dollars its moves have proven so far, counted as the
 * engine's month proof counts them, and under it what the month is and when it is charged.
 */
const MAP_THING = { spent_less: "supplier", more_per_sale: "customer" };
function mapLink(p) {
  const thing = MAP_THING[p?.kind], key = thing === "supplier" ? p.supplier : p.who;
  if (!thing || !key) return "";
  return ` <a href="#business?thing=${thing}&amp;key=${encodeURIComponent(fold(key))}" data-month-map>See the lines on your map</a>`;
}

export function monthLine(m) {
  if (!m) return "";
  // under the note, what each row of a kept list has brought so far this month, in the rule's own words (lib/own_proof.js)
  // each part opens to its customer or supplier on the owner's map, where every line behind the dollar is cited
  const parts = (m.parts ?? []).map((p) => `<p class="ow-note" data-month-part>${esc(p.says)}${mapLink(p)}</p>`).join("");
  return `<section class="ow-month" data-month aria-label="This month"><p class="ow-month-l"><b class="ow-money">${esc(m.line.money)}</b>${esc(m.line.rest)}</p>`
    + `<div><p class="ow-note">${esc(m.note)}</p>${parts}</div></section>`;
}

/**
 * Today's stock card (docs/build/STOCK.md, lib/owner_stock.js): what's low, the day it is out and the order to copy into
 * an email to the supplier; once counted with nothing low, one quiet line; before a count, what's selling and the count
 * to send. A count goes in like any file: the drop, or this card's button.
 */
export function stockCard(s) {
  if (!s) return "";
  const head = (tag, h) => `<section class="ow-ready is-on ow-stock" data-stock aria-labelledby="ow-stock-h"><div class="ow-ready-w"><p class="ow-tag">${tag}</p><h2 class="ow-paste-h" id="ow-stock-h">${h}</h2>`;
  const end = `<p class="ow-note" role="status" aria-live="polite" data-stock-said></p></div></section>`;
  if (s.state === "count") {
    const list = s.selling.map((p) => `<li><b>${esc(p.what)}</b>, about ${p.aWeek.toLocaleString("en-US")} a week${p.said ? `. It ${esc(p.said.slice(p.what.length).trim())}` : ""}</li>`).join("");
    return head("YOUR STOCK", "Know what to order before you're out.")
      + `<p class="ow-note">Send your last stock count, one line an item with how many you have and the day you counted, and I'll say what's low and write the order to each supplier.</p>`
      + (list ? `<p class="ow-tag">SELLING MOST, FROM YOUR INVOICES</p><ul class="ow-stock-l">${list}</ul>` : "")
      + `<div>${fileButton("Send a stock count")}</div>` + end;
  }
  if (s.state === "fine") return head("YOUR STOCK", "Everything you counted lasts until a new order would arrive.") + `<p class="ow-note">${esc(s.from)}</p>` + end;
  const [first] = s.items;
  const others = s.items.slice(1).map((i) => `<li><b>${esc(i.what)}</b>: about ${i.days} days left, out around ${esc(i.out)}.</li>`).join("");
  const orders = s.orders.map((o) => `<div class="ow-draft-card"><p class="ow-tag">YOUR ORDER TO ${esc(o.supplier.toUpperCase())}</p>`
    + `<ul class="ow-stock-l">${o.lines.map((l) => `<li><b>${l.qty.toLocaleString("en-US")}</b> × ${esc(l.what)}</li>`).join("")}</ul>`
    + `<p class="ow-note">Arrives around ${esc(o.arrives)} if it goes today. Up to what lasts until the next one, in whole cases and their minimum.</p>`
    + `<button class="ow-save" type="button" data-stock-copy="${esc(o.text)}">Copy the order</button></div>`).join("");
  return head(`RUNNING LOW${s.items.length + s.more > 1 ? ` · ${s.items.length + s.more} ITEMS` : ""}`, `${esc(first.what)} will be out around ${esc(first.out)}.`)
    + `<p class="ow-note">About ${first.days} days left. ${first.short ? `An order to ${esc(first.supplier)} today arrives around ${esc(first.arrives)}, ${first.late} day${first.late === 1 ? "" : "s"} after you're out, so the sooner it goes the shorter the gap.` : `An order to ${esc(first.supplier)} today arrives around ${esc(first.arrives)}, in time.`}</p>`
    + (others ? `<ul class="ow-stock-l">${others}</ul>` : "")
    + orders + `<p class="ow-note ow-stock-from">${esc(s.from)} Copy an order into an email to the supplier, or read it down the phone.</p>` + end;
}

/**
 * Today's card of the owner's own (docs/build/OWN.md, lib/own.js): what they asked Hubris to keep an eye on, through
 * their own assistant, in their words; each due today with what it shows from their files, the rest named with their day.
 * Every one of them, due or not, is in Built, where it can be taken out.
 */
export function ownCard(o) {
  if (!o || !(o.due.length || o.later.length)) return "";
  const each = o.due.map((w) => {
    const rows = w.rows.slice(0, 3).map((r) => `<li><b>${esc(r.who)}</b>: ${esc(r.says)}</li>`).join("");
    const body = w.needs ? `<p class="ow-note">It needs ${esc(w.needs)} first. Send one like any file.</p>`
      : w.total ? `<ul class="ow-stock-l">${rows}</ul>${w.total > 3 ? `<p class="ow-note">And ${w.total - 3} more.</p>` : ""}`
      : `<p class="ow-note">Nothing today.</p>`;
    // drawn as the stock card draws an order (assets/hubricon.css .ow-stock .ow-draft-card), so it adds no style of its own
    return `<div class="ow-draft-card" data-own-i><p><b>${esc(w.name)}</b>${w.total ? ` · ${w.total}` : ""}</p>`
      + `<p class="ow-note">You asked: “${esc(w.asked)}”</p>${body}</div>`;
  }).join("");
  const later = o.later.length ? `<p class="ow-note">Also yours: ${o.later.map((l) => `${esc(l.name)} (${esc(l.when[0].toLowerCase() + l.when.slice(1))})`).join(", ")}.</p>` : "";
  const shown = o.due.reduce((n, w) => n + (w.total ?? 0), 0);
  return `<section class="ow-ready is-on ow-stock ow-own" data-own aria-labelledby="ow-own-h"><div class="ow-ready-w"><p class="ow-tag">YOUR LISTS${o.due.length ? ` · ${o.due.length} TODAY` : ""}</p>`
    + `<h2 class="ow-paste-h" id="ow-own-h">${o.due.length ? (shown ? "What you asked me to keep an eye on." : "What you asked me to keep an eye on: nothing today.") : "What you asked me to keep an eye on."}</h2>`
    + each + later
    + `<p class="ow-note ow-stock-from">${esc(o.from)} Every one is in <a href="#built">Built</a>, where you can keep more or take one out.</p></div></section>`;
}

/**
 * Today, before the owner keeps any list: the lists ready for them in Built (lib/own_propose.js), named, the first with
 * how many it shows today, and the way to Built. Nothing here keeps anything: Keep is in Built.
 */
export function readyCard(y) {
  const ps = y?.proposed ?? [];
  if (!ps.length || y.lists?.length) return "";
  const [first] = ps;
  const n = ["No", "One", "Two", "Three"][ps.length] ?? String(ps.length);
  const noun = first.noun ?? "account";
  const shows = first.total ? `${first.name} shows ${first.total} ${first.total === 1 ? noun : `${noun}s`} today${first.rows[0] ? `, ${first.rows[0].who} first` : ""}.` : `${first.name} is one of them.`;
  return `<section class="ow-ready is-on ow-stock ow-own" data-own-ready aria-labelledby="ow-ready-h"><div class="ow-ready-w"><p class="ow-tag">READY FOR YOU · ${ps.length}</p>`
    + `<h2 class="ow-paste-h" id="ow-ready-h">${esc(`${n} ${ps.length === 1 ? "list is" : "lists are"} ready for you, from your own invoices.`)}</h2>`
    + `<p class="ow-note">${esc(`${ps.map((p) => p.name).join(", ").replace(/, ([^,]*)$/, " and $1")}. ${shows}`)}</p>`
    + `<p class="ow-note ow-stock-from"><a href="#built">See them in Built</a>, and keep the ones you want. Keeping one sends nothing.</p></div></section>`;
}

/** The camera's controls over the tree (section 10.2, Use): closer, farther, the whole tree. A branch opens its account. */
function camera() {
  return `<div class="ow-cam"><h2 class="ow-tree-h">Your customers</h2>`
    + `<div class="ow-zoom" role="group" aria-label="The camera"><button type="button" data-zoom="out" aria-label="Farther out" disabled>−</button>`
    + `<button type="button" data-zoom="in" aria-label="Closer in">+</button><button type="button" data-whole disabled>The whole tree</button></div>`
    + `<p class="ow-key">Each branch is a customer. Its figure is their sales over the last twelve months. Tap one for its orders.</p></div>`;
}

/** The ink tick a finished panel carries (section 9.2: no green, ever). */
const TICK = `<svg class="ow-tick" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const fileButton = (label, { accept = ".csv,.txt,text/csv,text/plain", main = false } = {}) =>
  `<label class="ow-file${main ? " is-main" : ""}"><input type="file" accept="${accept}" data-upload hidden><span>${esc(label)}</span></label>`;
/** A file, drawn in the drop box so it reads as the place a file goes. */
const DOC = `<svg class="ow-drop-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 2.75h7.25l3.75 3.75v14.75h-11z M13.5 2.75v4h4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
const later = (key) => `<button type="button" class="ow-later" data-skip="${key}">Skip for now</button>`;
/** Who a stuck owner writes to, by name: the founder's public address (the welcome email's "Reply to this email"). */
const HELP_EMAIL = "hagen.simmons@hubricon.com";

/** One rule as a sentence with its number in a box the owner can change. */
function ruleLine(r) {
  const box = `<input class="ow-n" type="number" inputmode="numeric" min="0" step="1" name="${r.key}" value="${r.n}" aria-label="${esc(r.sentence)}">`;
  const at = r.sentence.indexOf(String(r.n));
  if (at < 0) return `<li class="ow-rule">${esc(r.sentence)} ${box}</li>`;
  // the box keeps the word after it on its line ("5 %", "5 accounts."), so the sentence never breaks there
  const rest = r.sentence.slice(at + String(r.n).length);
  const glue = rest.match(/^\S*\s?\S*/)[0];
  const words = esc(r.sentence.slice(0, at)) + `<span class="ow-keep">${box}${esc(glue)}</span>` + esc(rest.slice(glue.length));
  return `<li class="ow-rule">${words}</li>`;
}

/**
 * Where the invoice export is, in the systems most of them run: one row of choices, and the one picked shows its
 * numbered steps (a radio each, the steps shown by assets/hubricon.css, no script; the first open on arrival). The words are the menus' own;
 * nothing here is pressed for the owner.
 */
const WHERE = [
  ["QuickBooks Online", ["Open Reports and search for Sales by Customer Detail.", "Set the dates to the last 12 months or more, then show the report.", "Export it to Excel, then save that file as CSV."]],
  ["QuickBooks Desktop", ["Reports, then Sales, then Sales by Customer Detail.", "Set the dates to the last 12 months or more.", "Excel, then Create New Worksheet, and pick a comma separated values (.csv) file."]],
  ["Xero", ["Open your invoices: Sales, then Invoices, then All.", "Export, as CSV."]],
  ["NetSuite", ["Reports, then Sales, then Sales by Customer Detail.", "Set the dates to the last 12 months or more, then refresh.", "Export it as CSV."]],
  ["Sage or another", ["Open the invoice history, or the sales detail report, with a line for each item.", "Set it to the last 12 months or more.", "Export it as CSV."]],
];
const whereTo = () => `<div class="ow-where"><div class="ow-sys-pick" role="radiogroup" aria-label="The export steps for the system you use"><span class="ow-help">Export steps for:</span>`
  + WHERE.map(([sys], i) => `<label class="ow-sys"><input type="radio" name="ow-sys" value="${i}"${i === 0 ? " checked" : ""}><span>${esc(sys)}</span></label>`).join("") + `</div>`
  + WHERE.map(([sys, steps], i) => `<ol class="ow-sys-steps" data-sys="${i}" aria-label="${esc(sys)}">${steps.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`).join("") + `</div>`;

function panelBody(p, { why = true, edit = false } = {}) {
  if (p.done && !edit) return `<p class="ow-done">${TICK}<span>${esc(p.said)}</span></p>`;
  const lead = `<p class="ow-ask">${esc(p.ask)}</p>${why && p.why ? `<p class="ow-note">${esc(p.why)}</p>` : ""}${p.skipped ? `<p class="ow-note">Left for later.</p>` : ""}`;
  if (p.key === "sales") {
    // the one step setup needs: the whole card takes the file, with the page's one filled button straight under the ask
    // and, under it, what file and what Hubris does with it; then, quietly, where the export is, and who to write to
    return lead + `<div class="ow-drop">${DOC}${fileButton("Choose your invoice export", { main: true })}<span class="ow-note">${esc(p.note)}</span>`
      + `${p.opens ? `<span class="ow-note ow-opens">${esc(p.opens)}</span>` : ""}</div>` + whereTo()
      + `<p class="ow-note">Stuck on the export? Write to us at <a href="mailto:${HELP_EMAIL}">${HELP_EMAIL}</a>.</p>`;
  }
  if (p.key === "bank") {
    // a statement is read the moment it is chosen or dropped; the button under the fields saves the fields
    return lead + `<div class="ow-row">${fileButton("Choose a statement or bills")}<span class="ow-note">Each read as soon as you choose it, one file at a time.</span></div>`
      + `<form class="ow-form" data-bank><label class="ow-field"><span>The software you pay for, one a line, with what each costs a month</span>`
      + `<textarea name="tools" rows="3" placeholder="e.g. QuickBooks 90&#10;Fishbowl 329">${esc(p.tools)}</textarea></label>`
      + `<div class="ow-pair"><label class="ow-field"><span>Minutes to take one order (Hubris starts at 5)</span><input name="minutes_per_order" type="number" inputmode="decimal" min="1" step="0.5" value="${esc(p.order_entry.minutes_per_order)}"></label>`
      + `<label class="ow-field"><span>Hourly cost of whoever takes it</span><input name="hourly_usd" type="number" inputmode="decimal" min="1" step="0.5" placeholder="$" value="${esc(p.order_entry.hourly_usd)}"></label></div>`
      + `<div class="ow-row"><button class="ow-save" type="submit">Save tools and costs</button>${p.skipped ? "" : later("bank")}</div></form>`;
  }
  return lead + `<form class="ow-form" data-rules><ol class="ow-rules">${p.rules.map(ruleLine).join("")}</ol>`
    + `<div class="ow-row"><button class="ow-save" type="submit">Looks good</button>${p.skipped ? "" : later("rules")}</div></form>`;
}

/**
 * The taps to put the app on a phone's Home Screen (section 8): an iPhone shows alerts only from there. As a row of
 * what comes next, it reads like the rows above it: what to do, why, and a link that opens the taps.
 */
const install = ({ row = false } = {}) => `<details class="ow-install"><summary>`
  + (row ? `<b>Put this app on your phone's Home Screen.</b><span>An iPhone shows alerts only from there. <u>Show me how</u></span>` : "Put Hubricon on your phone's Home Screen")
  + `</summary><p><b>iPhone:</b> open this page in Safari, tap Share, then Add to Home Screen. Open Hubricon from there.</p>`
  + `<p><b>Android:</b> in Chrome, tap the three dots, then Add to Home screen or Install app.</p>`
  + `<p>Then turn on alerts in Settings, so a win reaches you the moment it lands.</p></details>`;

/**
 * Settings' ALERTS (section 8, task 7g-2), for this device, as the browser reports it: reading,
 * off, on, blocked (the owner said no to the browser's question), iphone (Safari outside the Home
 * Screen app, where alerts can't be turned on) or unsupported. Drawn by assets/owner-app.js.
 */
export function alertsPanel(state, { sitting = false } = {}) {
  // in a setup sitting nobody has signed in from the owner's address yet, and no alert is emailed before that
  // (lib/owner_push.js): the panel says when email starts
  const byEmail = sitting
    ? "Each one is on Today too. Once you have signed in with the link in your email, it comes by email while no device has alerts on."
    : "Each one is on Today too, and comes by email while no device has alerts on.";
  const lead = `<p class="ow-tag">ALERTS</p><p class="ow-note">When a call lands or a move needs your yes, Hubris tells you on this device. ${byEmail}</p>`;
  const body = {
    reading: `<p class="ow-note">Checking this device.</p>`,
    off: `<button type="button" class="ow-action" data-alerts-on>Turn on alerts</button>`,
    on: `<p class="ow-line">Alerts are on for this device.</p><button type="button" class="ow-save" data-alerts-off>Turn them off</button>`,
    blocked: `<p class="ow-line">This browser is set to block alerts from Hubricon. Allow them in its settings for this site, then come back here.</p>`,
    iphone: `<p class="ow-line">On an iPhone, alerts come to the Hubricon app on your Home Screen. In Safari, tap Share, then Add to Home Screen, and turn them on from there.</p>`,
    unsupported: sitting
      ? `<p class="ow-line">This browser can't show alerts. Each one is on Today, and comes to your email once you have signed in.</p>`
      : `<p class="ow-line">This browser can't show alerts. Each one comes to your email instead.</p>`,
  }[state] ?? "";
  return `${lead}${body}<p class="ow-note" role="status" aria-live="polite" data-alerts-said></p>`;
}

/** A step's mark beside its number: what it needs from the owner, until it is done. */
const need = (p) => (p.done ? "" : `<span class="ow-chip">${p.key === "sales" ? "NEEDED" : p.skipped ? "LATER" : "OPTIONAL"}</span>`);

/**
 * One step of the checklist: the sales file always open; an optional step one line, opened on a click, until it is done.
 * As a row (once the invoices are in, beside them): its name and its mark on one line, why, and the link that opens it;
 * finished, its name and Change, then what arrived.
 */
function stepOf(p, { opens = null, row = false } = {}) {
  const head = `<span class="ow-panel-h">${row ? `<b class="ow-panel-n">${esc(p.name)}</b>` : `<span class="ow-tag">${esc(p.tag)}</span>`}${need(p)}</span>`;
  const main = p.key === "sales";
  const cls = `ow-panel${main && !p.done ? " is-here" : ""}${p.done ? " is-done" : ""}${p.skipped ? " is-skipped" : ""}${row ? " is-row" : ""}`;
  const attrs = `class="${cls}" data-panel="${p.key}"${p.key === "bank" || main ? " data-drop" : ""}`;
  if (main) return `<li ${attrs}>${head}${panelBody({ ...p, opens })}</li>`;
  // finished: what arrived, a line, and Change opens the same form again
  if (p.done) return `<li ${attrs}><details class="ow-fold"><summary>`
    + (row ? `<span class="ow-panel-h"><span class="ow-done">${TICK}<b class="ow-panel-n">${esc(p.name)}</b><span>${esc(p.short ?? p.said)}</span></span><span class="ow-fold-go">Change</span></span>`
      : `<span class="ow-tag">${esc(p.tag)}</span><span class="ow-done">${TICK}<span>${esc(p.said)}</span></span><span class="ow-fold-go">Change</span>`)
    + `</summary><div class="ow-fold-b">${row ? `<p class="ow-note">${esc(p.said)}</p>` : ""}${panelBody(p, { why: false, edit: true })}</div></details></li>`;
  return `<li ${attrs}><details class="ow-fold"><summary>${head}<span class="ow-why">${esc(p.why)}</span><span class="ow-fold-go">${esc(p.go ?? "Open it")}</span></summary>`
    + `<div class="ow-fold-b">${panelBody(p, { why: false })}</div></details></li>`;
}

const n$ = (n) => n.toLocaleString("en-US");
const builtRow = (n, words) => `<li><b>${n$(n)}</b><span>${esc(words)}</span></li>`;

const dayOf = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** The accounts gone quiet, the biggest by name: since when, and the note Hubris writes it. Two lines at most. */
function quietWords(b) {
  const q = b.quietOne;
  if (!q) return b.quiet === 1 ? "account gone quiet. Hubris writes it a note for your yes." : "accounts gone quiet. Hubris writes each a note for your yes.";
  return b.quiet === 1 ? `account gone quiet: ${q.name}, last order ${dayOf(q.last)}. Hubris writes it a note for your yes.`
    : `accounts gone quiet, the biggest ${q.name}, last order ${dayOf(q.last)}. Hubris writes each a note for your yes.`;
}

/**
 * What the bank and the bills turned up, a line each: what it is, the line that says it, the file it is from. Before
 * they are in, what will show here once they are; once they are in and turned up nothing, nothing.
 */
function foundOf(su) {
  const found = su.found ?? [];
  if (found.length) return `<section class="ow-found"><p class="ow-tag">WHAT HUBRIS FOUND</p><ul class="ow-found-l">`
    + found.map((f) => `<li><span>${esc(f.k)}</span><b>${esc(f.words)}</b><small>${esc(f.from)}</small></li>`).join("") + `</ul></section>`;
  const bank = su.panels.find((p) => p.key === "bank");
  return bank && !bank.done ? `<section class="ow-found is-empty"><p class="ow-tag">WHAT HUBRIS FOUND</p>`
    + `<p class="ow-found-e">Add your bank and bills to see the software Hubris could replace and any supplier price rise.</p></section>` : "";
}

/**
 * Once the invoices are in, in place of their step: what Hubris has, a line each; what it built from them, counted, and
 * the account gone quiet by name; then what the bank and bills turned up, a line each. The way in is under the headline.
 * Before, beside the first step, the same card on the invented sample.
 */
function payoff(su, { sample = false } = {}) {
  const b = sample ? su.sample : su.built;
  const [sales, bank, rules] = su.panels;
  const line = (p) => (p.done ? stepOf(p, { row: true }) : todoRow(p));
  const has = () => salesRow(sales) + line(bank) + (su.billsSaid ? billsRow(su) : "") + line(rules);
  const head = sample ? `<p class="ow-tag">FROM ${n$(b.lines)} INVOICE LINES</p>`
    : `<p class="ow-tag">WHAT HUBRIS HAS</p><ol class="ow-panels is-rows ow-has">${has()}</ol>`;
  return `<section class="ow-payoff${sample ? " is-sample" : ""}"${sample ? "" : ' data-panel="sales"'}>${head}<div class="ow-payoff-b"><div class="ow-payoff-l">${sample ? "" : `<p class="ow-tag">WHAT HUBRIS BUILT FROM THEM</p>`}<ul class="ow-built">`
    + builtRow(b.customers, b.customers === 1 ? "customer, with how often they usually order" : "customers, each with how often they usually order")
    + builtRow(b.items, b.items === 1 ? "item they buy from you" : "items they buy from you")
    + (b.quiet ? builtRow(b.quiet, quietWords(b)) : "")
    + `</ul>${sample ? "" : foundOf(su)}</div></div></section>`;
}

/** What the owner does once Today is open: answer what needs them, and keep the lists ready in Built. No AI needed. */
const NEXT = [
  ["Answer what needs you on Today.", "Each note Hubris writes is in your name, from your email. The ones your rules hold wait for your yes; the rest wait a day, so you can stop them."],
  ["Keep the lists ready in Built.", "Worked out on your invoices, from what you told us and what your customers buy. If you use an AI app, connect it in Settings to ask for more."],
];

/** The sales, in: a finished line, and Change takes a newer export. */
const salesRow = (p) => `<li class="ow-panel is-row is-done" data-drop><details class="ow-fold"><summary><span class="ow-panel-h"><span class="ow-done">${TICK}<b class="ow-panel-n">${esc(p.name)}</b><span>${esc(p.said)}</span></span><span class="ow-fold-go">Change</span></span></summary>`
  + `<div class="ow-fold-b"><div class="ow-row">${fileButton("Choose a newer invoice export")}<span class="ow-note">Read as soon as you choose it.</span></div></div></details></li>`;

/** What each optional step adds, in a few words, under its name; in the card beside done rows, only "Optional", on their line. */
const OPTIONAL = { bank: "shows software you could drop and supplier price rises", rules: "the limits Hubris keeps on prices, discounts and messages" };

/** A step not in yet, in the checklist: an empty ring, its name, that it can wait, and what adding it asks, behind its link. */
const todoRow = (p) => `<li class="ow-panel is-row is-todo${p.skipped ? " is-skipped" : ""}" data-panel="${p.key}"${p.key === "bank" ? " data-drop" : ""}><details class="ow-fold"><summary>`
  + `<span class="ow-panel-h"><span class="ow-done"><i class="ow-ring" aria-hidden="true"></i><b class="ow-panel-n">${esc(p.name)}</b><span>${p.skipped ? "Left for later" : `Optional${OPTIONAL[p.key] ? `<span class="ow-opt-more"> · ${esc(OPTIONAL[p.key])}</span>` : ""}`}</span></span><span class="ow-fold-go">${esc(p.go ?? "Open it")}</span></span>`
  + `</summary><div class="ow-fold-b">${panelBody(p, { why: true })}</div></details></li>`;

/** The supplier bills, once they are in: a finished row like the others, and Change takes newer bills. */
const billsRow = (su) => `<li class="ow-panel is-row is-done" data-panel="bills" data-drop><details class="ow-fold"><summary>`
  + `<span class="ow-panel-h"><span class="ow-done">${TICK}<b class="ow-panel-n">Your supplier bills</b><span>${esc(su.billsShort)}</span></span><span class="ow-fold-go">Change</span></span>`
  + `</summary><div class="ow-fold-b"><p class="ow-note">${esc(su.billsSaid)}</p><div class="ow-row">${fileButton("Choose newer supplier bills")}<span class="ow-note">Read as soon as you choose it.</span></div></div></details></li>`;

const HELP = `<p class="ow-help">Stuck? Write to us at <a href="mailto:${HELP_EMAIL}">${HELP_EMAIL}</a>.</p>`;
const LIVE = `<p class="ow-count" aria-live="polite" data-count></p><p class="ow-said" role="status" aria-live="polite" data-said></p>`;

/**
 * Beside the steps: before the file, the card it turns into, on the invented sample, said so first; once it is in, what
 * comes next on Today, ending with the app on their phone, and who to write to.
 */
function setupSide(su) {
  if (su.sample) return `<aside class="ow-setup-side"><p class="ow-tag">WHAT YOU&#39;LL SEE ONCE YOUR FILE IS IN</p>`
    + `<p class="ow-src">An invented example: ${esc(su.sample.business)}&#39;s file.</p>${payoff(su, { sample: true })}</aside>`;
  return `<aside class="ow-setup-side"><p class="ow-tag">THEN</p><ol class="ow-next">`
    + NEXT.map(([t, line]) => `<li><b>${esc(t)}</b><span>${esc(line)}</span></li>`).join("") + `<li class="ow-next-app">${install({ row: true })}</li></ol>`
    + `${LIVE}${HELP}</aside>`;
}

/**
 * Setup, on the call (section 10.1, amended 2026-12-09 and 2026-12-12): the outcome as the headline, under the owner's
 * name; the one step it needs first, as the page's one filled button, and the two optional steps under it; beside them
 * the card the file turns into, on the invented sample. Once the invoices are in: what Hubris built from them and the
 * way into Today, the whole of the main column; beside it what comes next and who to write to.
 */
export function setupScreen(view) {
  const su = view.setup;
  const [sales, ...rest] = su.panels;
  const open = su.canOpen && su.built;
  const allDone = rest.every((p) => p.done);
  // once the invoices are in, the way in sits under the headline, the same place whatever else is done, with what
  // waits there before anything goes to a customer
  const go = open ? `<div class="ow-open ow-setup-go"><button class="ow-action" type="button" data-open>Open Today →</button>`
    + `<p class="ow-note">Every note Hubris drafts waits there first: for your yes, or a day for you to stop it.</p></div>` : "";
  return `<section class="ow-setup${open ? " is-open" : ""}" data-state="setup">`
    + `<header class="ow-setup-h"><p class="ow-hello">${esc(su.welcome)}</p><h1 class="ow-welcome">${esc(su.headline)}</h1><p class="ow-lead">${esc(su.lead)}</p>${go}</header>`
    + `<div class="ow-setup-grid"><div class="ow-setup-steps">`
    // on a phone the card pushes the way in off the screen, so it shows once more under the card
    + (open ? payoff(su) + `<div class="ow-open ow-setup-again"><button class="ow-action" type="button" data-open>Open Today →</button></div>`
      // the file's step, then the two optional ones, a row each
      : `<ol class="ow-panels">${stepOf(sales, { opens: su.openNote })}</ol>${LIVE}`
        + `<p class="ow-tag ow-opt-h">${allDone ? "ALSO ADDED" : "LATER, IF YOU LIKE"}</p>`
        + `<ol class="ow-panels is-rows ow-has${allDone ? " is-all" : ""}">${rest.map((p) => (p.done ? stepOf(p, { row: true }) : todoRow(p))).join("")}</ol>`)
    + `</div>${setupSide(su)}</div></section>`;
}

// ── What needs the owner (Today's first card, and an account's page) ──

/** "lines 6,658 to 6,830 (12 lines)", or the one line. */
function linesSaid(lines) {
  if (!lines?.length) return "";
  const n = (x) => Number(x).toLocaleString("en-US");
  const lo = Math.min(...lines), hi = Math.max(...lines);
  return lines.length === 1 ? `line ${n(lo)}` : `lines ${n(lo)} to ${n(hi)} (${lines.length} lines)`;
}

/**
 * One planned move. Ten seconds: what, what Hubris expects from it, and the answer (Yes and Not now when it waits for a
 * yes, Stop this when it goes ahead inside the house rules). One minute, opened in place under "Why": what Hubris saw
 * in the owner's own invoices (for a late account, its usual gap and how late it is), the note in the owner's name, and
 * the rule that holds it. "Not now" stops this move; if the same thing is still true after lib/agent.js
 * RECALL_AFTER_DAYS, Hubris may raise it again.
 */
function moveItem(m, { at = null, open = false } = {}) {
  const rule = at ? (m.why ? `Your rule: ${m.why}` : "") : (m.why ? `Your rule: ${m.why} ${m.when}` : m.when);
  const why = (m.noticed ? `<p class="ow-move-saw">${esc(m.noticed)}</p>` : "")
    + (m.words ? `<div class="ow-move-note"><p class="ow-dreply-k">The note${m.who ? ` to ${esc(m.who)}` : ""}, in your name</p><p class="ow-dreply">${esc(m.words)}</p></div>` : "")
    + (rule ? `<p class="ow-note">${esc(rule)}</p>` : "");
  return `<li class="ow-move" data-move="${esc(m.id)}">${at ? `<p class="ow-move-n">${at.n} of ${at.of}</p>` : ""}<p class="ow-move-what">${esc(m.move)}</p>`
    // a reminder to a late account has no dollar range (lib/agent.js NO_RANGE): it says how it counts instead
    + (m.range ? `<p class="ow-move-exp">Hubris expects <b class="ow-money">${esc(m.range)}</b> from it in the next 30 days.</p>` : `<p class="ow-move-exp">${esc(NO_RANGE)}</p>`) + `<div class="ow-row">`
    + (m.needsYes
      ? `<button class="ow-yes" type="button" data-answer="yes" data-call="${esc(m.id)}">Yes</button><button class="ow-save" type="button" data-answer="no" data-call="${esc(m.id)}">Not now</button>`
      : `<button class="ow-save" type="button" data-answer="stop" data-call="${esc(m.id)}">Stop this</button>`)
    + `</div>` + (why ? `<details class="ow-why"${open ? " open" : ""}><summary>Why</summary><div class="ow-why-b">${why}</div></details>` : "") + `</li>`;
}

/** How many waiting moves Today shows before the rest fold away, opened in place. */
export const HOME_MOVES = 3;

/**
 * What needs the owner, first on Today: an account still ordering but no longer buying an item it bought again and
 * again, when there is one, its reason open (STOPPED BUYING AN ITEM); then every move waiting for a yes, the first
 * HOME_MOVES shown and the rest folded under "N more waiting"; then, folded, the moves that go ahead inside the house
 * rules unless the owner stops them, each with Stop this. Nothing here leaves Today.
 */
export function waitingMoves(c) {
  const all = c?.coming ?? [];
  // first, whatever its state: an account still ordering but no longer buying an item it bought again and again, which
  // the owner can't see from their chair (lib/owner_calls.js RANK, 2026-12-13); its own Yes and Not now, or Stop this
  const lead = all.filter((m) => m.lead);
  const w = all.filter((m) => m.needsYes && !m.lead), going = all.filter((m) => !m.needsYes && !m.lead);
  if (!lead.length && !w.length && !going.length) return "";
  const list = (ms, from) => ms.map((m, i) => moveItem(m, { at: { n: from + i + 1, of: w.length }, open: !lead.length && from + i === 0 })).join("");
  const rest = w.length - HOME_MOVES;
  const first = lead.length ? `<p class="ow-tag" id="ow-lead-h">STOPPED BUYING AN ITEM · ${lead.length}</p><ul class="ow-moves">${lead.slice(0, HOME_MOVES).map((m, i) => moveItem(m, { open: i === 0 })).join("")}</ul>`
    + (lead.length > HOME_MOVES ? `<details class="ow-more-w"><summary class="ow-more">${lead.length - HOME_MOVES} more</summary><ul class="ow-moves">${lead.slice(HOME_MOVES).map((m) => moveItem(m)).join("")}</ul></details>` : "") : "";
  return `<section class="ow-waiting" aria-labelledby="${lead.length ? "ow-lead-h" : "ow-waiting-h"}">` + first
    + (w.length ? `<p class="ow-tag" id="ow-waiting-h">WAITING FOR YOUR YES · ${w.length}</p><ul class="ow-moves">${list(w.slice(0, HOME_MOVES), 0)}</ul>`
      + (rest > 0 ? `<details class="ow-more-w"><summary class="ow-more">${rest} more waiting</summary><ul class="ow-moves">${list(w.slice(HOME_MOVES), HOME_MOVES)}</ul></details>` : "")
      : lead.length ? "" : `<p class="ow-tag" id="ow-waiting-h">NOTHING WAITS FOR YOUR YES</p>`)
    + (going.length ? `<details class="ow-going"><summary><span>${going.length === 1 ? "One move goes" : `${going.length} moves go`} ahead inside your rules unless you stop ${going.length === 1 ? "it" : "them"}.</span><span class="ow-fold-go">See ${going.length === 1 ? "it" : "them"}</span></summary>`
      + `<ul class="ow-moves">${going.map((m) => moveItem(m)).join("")}</ul></details>` : "")
    + `</section>`;
}

// ── The Accounts (section 10.4, task 7d) ──

const BACK = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5L7 10l5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** One account's page: the branch through time above, and three plain columns below it. */
export function accountPage(view, { width = 1120, phone = false } = {}) {
  const a = view.account;
  if (!a) {
    return `<section class="ow-account" data-room-body="account"><a class="ow-back" href="#home" data-back>${BACK}<span>The whole tree</span></a>`
      + `<p class="ow-empty">That account is not on your tree.</p></section>`;
  }
  const svg = drawBranch(a.branch, { width, height: Math.round(phone ? width * 0.6 : Math.min(270, width * 0.25)), phone });
  const facts = a.facts.map((x) => `<div class="ow-fact"><dt>${esc(x.label)}</dt><dd${x.money ? ' class="ow-money"' : ""}>${esc(x.figure)}</dd></div>`).join("");
  const contact = [a.contact.phone, a.contact.email].filter(Boolean).map(esc).join(" · ");
  const moves = a.coming.map((m) => moveItem(m)).join("");
  return `<section class="ow-account" data-room-body="account" data-account="${esc(a.name)}">`
    + `<a class="ow-back" href="#home" data-back>${BACK}<span>The whole tree</span></a>`
    + `<h1 class="ow-greeting">${esc(a.name)}</h1>`
    + `<figure class="ow-branch">${svg}<figcaption class="ow-note" aria-live="polite" data-leaf>Tap a leaf for that order.</figcaption></figure>`
    + `<div class="ow-cols">`
    + `<section><p class="ow-tag">WHAT I SEE</p><p class="ow-see">${esc(a.see)}</p></section>`
    + `<section><p class="ow-tag">THE FACTS</p><dl class="ow-facts">${facts}</dl>${contact ? `<p class="ow-note">${contact}</p>` : ""}</section>`
    + `<section class="ow-do"><p class="ow-tag">WHAT YOU CAN DO</p><blockquote class="ow-message">${esc(a.share.text)}</blockquote>`
    + `<div class="ow-row"><a class="ow-yes" href="${esc(a.share.sms)}" data-shared="${esc(a.name)}">${esc(a.share.label)}</a><a class="ow-later" href="${esc(a.share.mail)}" data-shared="${esc(a.name)}">By email</a></div>`
    + (moves ? `<p class="ow-tag">COMING UP</p><ul class="ow-moves">${moves}</ul>` : "")
    + `</section></div></section>`;
}

// ── What it brought in (section 10.5, task 7e): the sealed calls, at the foot of Built since 2026-12-19 ──

const groups = (hex) => (String(hex ?? "").match(/.{1,8}/g) ?? []).join(" ");

function verdictRow(c) {
  const meta = [c.called == null ? null : `Called ${esc(c.called)}`, c.made ? `Made <b class="ow-money">${esc(c.made)}</b>` : null, c.made ? esc(c.grade) : null, `<b>${esc(c.verdict)}</b>`].filter(Boolean);
  const cert = `<div class="vd-cert" id="cert-${esc(c.id)}" hidden>`
    + `<div class="vd-cert-seal">${rosette(c.fingerprint, { size: 168, landed: c.landed })}</div>`
    + `<div class="vd-cert-body"><p class="ow-tag">THE CERTIFICATE</p><p class="vd-cert-words">${esc(c.words)}</p><dl class="ow-facts">`
    + `<div class="ow-fact"><dt>SEALED</dt><dd>${esc(c.sealed)}</dd></div>`
    + (c.called == null ? "" : `<div class="ow-fact"><dt>CALLED</dt><dd>${esc(c.called)}</dd></div>`)
    + `<div class="ow-fact"><dt>MADE</dt><dd${c.made ? ' class="ow-money"' : ""}>${esc(c.made ?? c.verdict)}</dd></div>`
    + (c.made ? `<div class="ow-fact"><dt>GRADE</dt><dd>${esc(c.grade)}</dd></div>` : "")
    + `</dl><p class="vd-fp"><span class="ow-tag">FINGERPRINT</span> <code>${esc(groups(c.fingerprint))}</code></p>`
    + (c.file ? `<p class="ow-note">It rests on ${esc(c.file)}${c.lines.length ? `, ${esc(linesSaid(c.lines))}` : ""}.</p>` : "")
    + (c.rows ? `<p class="ow-note">${esc(c.rows)}</p>` : "")
    + `<p class="ow-note">${esc(c.window)}</p>${c.how ? `<p class="vd-how">${esc(c.how)}</p>` : ""}`
    + (c.parts ?? []).map((says) => `<p class="ow-note">${esc(says)}</p>`).join("") + `</div></div>`;
  return `<li class="vd-row" data-vd-row="${esc(c.id)}" data-state="${esc(c.state)}">`
    + `<button class="vd-head" type="button" aria-expanded="false" aria-controls="cert-${esc(c.id)}" data-vd-open="${esc(c.id)}">`
    + `<span class="ow-ros">${rosette(c.fingerprint, { size: 40, landed: c.landed })}</span>`
    + `<span class="ow-call-text"><span class="ow-call-said">${esc(c.words)}</span><span class="vd-meta">${meta.join(" · ")}</span></span></button>${cert}</li>`;
}

/**
 * What it brought in (lib/owner_verdict.js), at the foot of Built: one line for every call sealed and graded, the calls
 * themselves listed under it, each opening its certificate, and the two doors: the sealed copy to download with its own
 * checker, and /verify. Drawn only once a call is sealed.
 */
export function recordSection(v) {
  if (!v) return "";
  const said = v.line
    ? `${esc(`${v.line.calls} call${v.line.calls === 1 ? "" : "s"}. ${v.line.landed} landed. ${v.line.missed} missed.`)} <b class="ow-money">${esc(v.line.money)}</b> ${esc(`proven since ${v.line.since}.`)}`
    : v.lists ? "" : v.list.length ? esc("Every call below is sealed. Each is graded 30 days after it goes out.") : esc("Each call Hubris makes is sealed here the moment it is made, before anything is done about it.");
  // what the lists the owner keeps brought (lib/own_proof.js): its own sentence, beside the moves' and never added to theirs
  const lists = v.lists ? `<p class="vd-line" data-record-lists>${esc(v.lists.lead)}${v.lists.money ? ` <b class="ow-money">${esc(v.lists.money)}</b> ${esc(v.lists.rest)}` : ""}</p>` : "";
  return `<section class="ow-record" data-record aria-labelledby="ow-record-h"><p class="ow-tag" id="ow-record-h">WHAT IT BROUGHT IN</p>${said ? `<p class="vd-line">${said}</p>` : ""}${lists}`
    + (v.pending ? `<p class="ow-note">${esc(v.pending)}</p>` : "")
    + `<div class="ow-row"><button class="ow-save" type="button" data-download>${esc(v.download.label)}</button>`
    + `<a class="ow-later" href="${esc(v.verify.href)}" target="_blank" rel="noopener">${esc(v.verify.label)}</a></div>`
    + `<p class="ow-note" role="status" aria-live="polite" data-download-said>${esc(v.download.note)}</p>`
    // the calls themselves, open under the two doors, so nothing is folded away
    + (v.list.length ? `<p class="ow-tag ow-record-k">${v.lists ? "EVERYTHING SEALED" : "EVERY CALL"} · ${v.list.length}</p><ol class="vd-list">${v.list.map(verdictRow).join("")}</ol>` : "")
    + `</section>`;
}

// ── Built (what Hubris made for the owner: docs/build/OWN.md; ready on day one, docs/build/FDE.md) ──

/** What a thing built brings, and whether that counts toward the month yet (lib/results.js). */
function resultLine(key) {
  const r = RESULTS[key];
  if (!r) return "";
  return `<p class="ow-note rc-result"><b>What it brings:</b> ${esc(r.said)}. ${r.counts ? "Counted toward your month on your own files." : esc(r.why)}</p>`;
}

/** What a list shows on the owner's latest files: the first three names, or what it needs first, or nothing. */
function listShows(w, tag) {
  const rows = w.rows.slice(0, 3).map((r) => `<li><b>${esc(r.who)}</b>: ${esc(r.says)}</li>`).join("");
  return w.needs ? `<p class="ow-note">It needs ${esc(w.needs)} first. Send one like any file.</p>`
    : w.total ? `<p class="ow-tag">${tag} · ${w.total}</p><ul class="ow-stock-l">${rows}</ul>${w.total > 3 ? `<p class="ow-note">And ${w.total - 3} more.</p>` : ""}`
    : `<p class="ow-note">Nobody on your latest files. It shows names the day somebody is.</p>`;
}

const WORD = ["No", "One", "Two", "Three"];
/** The one line in Built about the owner's own AI: offered, never needed. */
function aiLine(ai) {
  return ai.on ? `<p class="ow-note yr-ai-l">Your AI: ${esc(ai.said)} Ask it for more lists in your own words; it keeps them here.</p>`
    : `<p class="ow-note yr-ai-l">Use Claude, ChatGPT or another AI? <a href="#wiring">Connect it in Settings</a> and ask for more lists in your own words. Nothing here needs it.</p>`;
}

/**
 * Your gaps, beside the lists (lib/owner_gaps.js; the workspace look, 2026-12-19): what the owner has told Hubris their
 * software leaves them doing by hand, each in their own words with what became of it: built (a list made from it is
 * kept, so it is on Today), ready (a list is ready from it, for them to look at and keep if it is what they meant) or
 * heard (kept as said; nothing is built from it today). Under them, the box where they say the next one, any day. A gap
 * said in the app can be taken out; the call's answers stay.
 */
const GAP_STATE = {
  built: { key: "built", chip: "Built", says: (name) => `${name ?? "Your list"}, on Today.` },
  ready: { key: "ready", chip: "Ready", says: (name) => `${name ?? "A list"} is ready. See if it is what you meant.` },
  heard: { key: "heard", chip: "Heard", says: () => "Nothing is built from it today." },
};
export function gapsRail(g) {
  const list = g?.list ?? [];
  const rows = list.map((x) => {
    const state = GAP_STATE[x.state] ?? GAP_STATE.heard;
    return `<li class="yr-gap is-${state.key}" data-gap="${esc(x.id)}"><span class="ws-state">${state.chip}</span>`
      + `<q class="yr-gap-w">${esc(x.words)}</q><span class="yr-gap-s">${esc(x.when)}${x.when ? " · " : ""}${esc(state.says(x.name))}</span>`
      + (x.mine ? `<button class="yr-gap-x" type="button" data-gap-drop="${esc(x.id)}" aria-label="Take this gap out">Take it out</button>` : "") + `</li>`;
  }).join("");
  return `<aside class="yr-gaps ws-card" aria-labelledby="yr-gaps-h"><div class="ws-card-h"><p class="ws-label" id="yr-gaps-h">Your gaps</p>`
    + (list.length ? `<p class="ws-label">${g.built} of ${g.total} built</p>` : "") + `</div>`
    + (rows ? `<ul class="yr-gap-l">${rows}</ul>` : `<p class="ow-note yr-gap-0">Nothing said yet. What you tell me here is kept in your own words.</p>`)
    + `<form class="yr-say" data-gap-form><label class="yr-say-l" for="yr-say-t">What do you still do by hand, or wish your software did?</label>`
    + `<textarea class="yr-say-t" id="yr-say-t" name="words" rows="3" maxlength="300" data-gap-words placeholder="Say it the way you would say it to us."></textarea>`
    + `<div class="ow-row"><button class="ow-yes" type="submit">Tell Hubris</button></div>`
    + `<p class="ow-note">I build what I can from your own files, as a list you can keep. What I can't build today stays here in your words.</p>`
    + `<p class="ow-said" role="status" aria-live="polite" data-gap-said></p></form></aside>`;
}

/**
 * Built: the owner's gaps down the side (gapsRail), and beside them the lists they keep, each with the day it was kept,
 * whose words it came from (a gap they named, what they asked, or the list ready for them that they kept), what
 * it shows on their latest files and "Take it out"; then the lists ready for them (lib/own_propose.js: built from a gap
 * they said in the app, from what they told Hagen on the demo, then their own top items), each with why, today's names
 * and Keep; then one line offering their own AI, if they use one; then, once any call is sealed, what it brought in.
 * Hubris makes no move of its own (Hagen, 2026-12-19: "Only what owners name or keep"), so this is all it has done for
 * them. Nothing here needs an AI.
 */
export function builtRoom(view) {
  const y = view.yours ?? { lists: [], proposed: [], ai: { on: false, said: "Not connected yet." }, from: null };
  const proposed = y.proposed ?? [];
  // whose words each came from: a gap the owner named (on the call, or in the app) that it was built for, else what they asked
  const gap = (w) => (y.gaps?.list ?? []).find((g) => g.state === "built" && g.name && g.name.toLowerCase() === String(w.name).toLowerCase());
  const from = (w) => {
    const g = gap(w);
    const words = String(g?.words ?? "").trim();
    if (g) return `You said ${g.when === "On the call" ? "on the call" : `on ${esc(g.when)}`}: “${esc(/[.?!]$/.test(words) ? words : `${words}.`)}”`;
    return `${w.kept === "proposed" ? "You kept" : "You asked"}: “${esc(w.asked)}”`;
  };
  const lists = y.lists.map((w) => `<li class="ow-draft-card yr-list" data-own-i="${esc(w.name)}"><p class="yr-name"><b>${esc(w.name)}</b>${w.made_at ? `<span class="vd-meta"> · kept ${esc(dayShort(w.made_at))}</span>` : ""}</p>`
    + `<p class="yr-asked">${from(w)}</p><p class="ow-note">${esc(w.said)}</p>${resultLine(w.result)}${listShows(w, "LAST SHOWN")}`
    + `<div class="ow-row"><button class="ow-save" type="button" data-own-drop="${esc(w.name)}">Take it out</button></div></li>`).join("");
  const ready = proposed.map((p) => `<li class="ow-draft-card yr-list yr-ready" data-own-p="${esc(p.key)}"><p class="yr-name"><b>${esc(p.name)}</b></p>`
    + `<p class="yr-asked">“${esc(p.asked)}”</p><p class="ow-note">${esc(p.why)}</p>${listShows(p, "TODAY")}`
    + `<p class="ow-note">${esc(p.said)}</p>`
    + `<div class="ow-row"><button class="ow-yes" type="button" data-own-keep="${esc(p.key)}">Keep</button></div></li>`).join("");
  const lead = lists ? "Your lists, worked out fresh on your own invoices. Each shows on Today on the days it says."
    : ready ? `${WORD[proposed.length] ?? proposed.length} ${proposed.length === 1 ? "list is" : "lists are"} ready for you, worked out on your own invoices. Keep the ones you want, and each shows on Today.`
    : "Your lists show here once your invoices are in.";
  // the gaps open with the lists: once the owner's invoices are in (there is nothing to build a gap from before)
  const open = Boolean(y.from);
  const main = (lists ? `<ul class="yr-lists">${lists}</ul>` : "")
    + `<p class="ow-said" role="status" aria-live="polite" data-yours-said></p>`
    + (ready ? `<section class="yr-try" aria-labelledby="yr-ready-h"><p class="ow-tag" id="yr-ready-h">READY FOR YOU · ${proposed.length}</p>`
      + `<p class="ow-note">Keeping one sends nothing. It shows on Today, worked out fresh from every file you send, and you can take it out any time.</p>`
      + `<ul class="yr-lists">${ready}</ul></section>` : "")
    + (y.from && (lists || ready) ? `<p class="ow-note">${esc(y.from)}</p>` : "")
    + aiLine(y.ai);
  const v = view.verdict;
  const calls = v && (v.line || v.list?.length) ? recordSection(v) : "";
  // the map every list stands on, first: what Hubris knows of the business and where each part comes from
  const map = y.from ? `<a class="ws-card ob-open" href="#business"><span class="ws-label">Your business, mapped</span><span class="ob-open-t">Every customer, order, item and supplier Hubris reads, how each connects, and the file lines each comes from.</span><span class="ob-open-go" aria-hidden="true">→</span></a>` : "";
  return `<section class="ow-yours" data-room-body="built"><h1 class="ow-greeting">Built</h1><p class="ow-line">${esc(lead)}</p>${map}`
    + (open ? `<div class="yr-cols">${gapsRail(y.gaps)}<div class="yr-main">${main}</div></div>` : main) + calls + `</section>`;
}

// ── Settings (section 10.7, task 7f; one line each since 2026-12-12) ──

function plate(r) {
  return `<li class="wr-plate" data-root="${esc(r.key)}" data-health="${esc(r.health)}"><p class="wr-name">${esc(r.name)}</p><p class="wr-said">${esc(r.said)}</p></li>`;
}

/** YOUR PLAN, drawn from GET /api/owner?plan=1 (the app fills it; the still frames hand it in). */
export function planPanel(plan, say = null) {
  if (!plan) return `<p class="ow-tag">YOUR PLAN</p><p class="ow-note">${esc(say ?? "No card on file for this business yet. We set it up with you on the call.")}</p>`;
  const links = [
    plan.can.card ? `<button class="ow-save" type="button" data-plan-do="card">Update card</button>` : "",
    plan.can.pause ? `<button class="ow-save" type="button" data-plan-do="pause">Pause for a month</button>` : "",
    plan.can.cancel ? `<button class="ow-later" type="button" data-plan-cancel>Cancel</button>` : "",
  ].join("");
  return `<p class="ow-tag">YOUR PLAN</p><dl class="ow-facts">`
    + `<div class="ow-fact"><dt>FEE</dt><dd>${esc(plan.fee)}</dd></div>`
    + `<div class="ow-fact"><dt>CARD</dt><dd>${esc(plan.card ?? "None saved")}</dd></div></dl>`
    + `<p class="wr-next">${esc(plan.next)}</p>${links ? `<div class="ow-row">${links}</div>` : ""}`
    + `<form class="wr-exit" data-plan-exit hidden><label for="exit-why">What didn't work for you?</label><textarea id="exit-why" name="why" rows="3"></textarea>`
    + `<div class="ow-row"><button class="ow-yes" type="submit">Cancel my plan</button><button class="ow-save" type="button" data-plan-keep>Keep my plan</button></div></form>`
    + `<p class="ow-note" role="status" aria-live="polite" data-plan-said></p>`;
}

/** A file gone stale or unreadable, with the button that sends it again. */
function fileFixes(roots) {
  const name = (s) => s.charAt(0) + s.slice(1).toLowerCase();
  const said = (r) => r.health === "stale" ? `${r.said.replace(/^Stale\. /, "")} Until the new one is in, Hubris works from that one.` : r.said.replace(/^Broken\. /, "");
  const items = roots.filter((r) => r.fix).map((r) => `<li><p><b>${esc(name(r.name))}</b> · ${esc(said(r))}</p>`
    + `<label class="ow-yes"><input type="file" accept=".csv,.txt,text/csv,text/plain" data-upload hidden><span>${esc(r.fix.label)}</span></label></li>`);
  return items.length ? `<section class="wr-needs" aria-labelledby="wr-needs-h"><p class="ow-tag" id="wr-needs-h">NEEDS YOU · ${items.length}</p><ul>${items.join("")}</ul></section>` : "";
}

/** The files Settings lists: the three Hubris reads, each with how old it is. */
const FILE_ROOTS = ["invoices", "bills", "bank"];

/**
 * Settings: one line each, in this order: their AI (connected or not, and the way to connect it, where the key is
 * turned off too), their files (what is on file and how old), their rules (opened in place, each number saved as it
 * changes) and their plan; then their sign-in (the passkeys that open the business), then this device's alerts, once
 * the server has them switched on.
 */
export function settingsRoom(view, { plan = undefined, alerts = null } = {}) {
  const w = view.wiring;
  const ai = view.yours?.ai ?? { on: false, said: "Not connected yet." };
  const files = w.roots.filter((r) => FILE_ROOTS.includes(r.key));
  const rules = w.rules.length;
  return `<section class="ow-wiring" data-room-body="wiring"><h1 class="ow-greeting">Settings</h1>`
    + fileFixes(files)
    + `<ul class="st-rows">`
    + `<li class="st-row" data-st="ai"><div class="st-h"><p class="st-k">Your AI</p><p class="st-v">${esc(ai.on ? ai.said : `If you use one: Claude, ChatGPT, Gemini or another. ${MCP_UNDER} Nothing in the app needs it.`)}</p></div>${connectButton(ai)}</li>`
    + `<li class="st-row" data-st="files"><div class="st-h"><p class="st-k">Your files</p>${files.length ? `<ul class="wr-plates">${files.map(plate).join("")}</ul>` : `<p class="st-v">None on file yet.</p>`}</div>`
    + `<label class="ow-save"><input type="file" accept=".csv,.txt,text/csv,text/plain" data-upload hidden><span>Send a file</span></label>`
    + `<p class="ow-said" role="status" aria-live="polite" data-said></p></li>`
    + `<li class="st-row" data-st="rules"><details class="st-fold"><summary><span class="st-h"><span class="st-k">Your rules</span>`
    + `<span class="st-v">${rules === 4 ? "Four" : rules} limits Hubris keeps. It asks you before it goes past any of them.</span></span><span class="ow-fold-go">Change</span></summary>`
    + `<form data-wiring-rules><ul class="ow-rules">${w.rules.map(ruleLine).join("")}</ul></form>`
    + `<p class="ow-note" role="status" aria-live="polite" data-rules-said>Each number is saved the moment you change it.</p></details></li>`
    + `<li class="st-row" data-plan>${plan === undefined ? `<p class="ow-tag">YOUR PLAN</p><p class="ow-note">Reading your plan.</p>` : planPanel(plan)}</li>`
    // the owner's passkeys (lib/sign_in_server.js): filled in once /api/signin lists them; hidden in a sitting
    + `<li class="st-row" data-st="signin" data-passkeys hidden></li>`
    // hidden until the server says alerts are switched on (a VAPID key); then the device's own state is drawn
    + `<li class="st-row" data-alerts${alerts ? "" : " hidden"}>${alertsPanel(alerts ?? "reading")}${install()}</li>`
    + `</ul></section>`;
}

const keyDay = (iso) => (iso ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(iso)) : null);
/**
 * Settings' sign-in row (docs/build/SIGN_IN.md): each passkey that opens this business, the one this session came
 * from marked, each with Remove; a passkey added on this device; and signing out on every device at once.
 */
export function passkeysPanel(list = []) {
  const rows = list.map((p) => `<tr><td>${esc(p.name || "Passkey")}${p.here ? ` <span class="ow-tag">This device</span>` : ""}</td>`
    + `<td class="st-num">${esc(keyDay(p.created_at) ?? "")}</td><td class="st-num">${esc(keyDay(p.last_used_at) ?? "Not yet")}</td>`
    + `<td><button type="button" class="ow-later" data-passkey-remove="${esc(p.id)}">Remove</button></td></tr>`).join("");
  return `<div class="st-h"><p class="st-k">Sign-in</p><p class="st-v">${list.length === 1 ? "One passkey opens" : `${list.length} passkeys open`} your business. Each opens with its device's face, fingerprint or screen lock. Remove one you no longer have.</p></div>`
    + (list.length ? `<table class="st-keys"><thead><tr><th>Passkey</th><th>Made</th><th>Last used</th><th><span class="sr-only">Remove</span></th></tr></thead><tbody>${rows}</tbody></table>` : "")
    + `<div class="ow-row"><button type="button" class="ow-save" data-passkey-add>Add a passkey on this device</button><button type="button" class="ow-later" data-sign-out-everywhere>Sign out everywhere</button></div>`
    + `<p class="ow-note" role="status" aria-live="polite" data-passkeys-said></p>`;
}

/**
 * Connecting the owner's own AI, if they use one (section 15, task 13b): the button, in Settings (Built links there in
 * one line), opens the panel. With no
 * key on, the press makes the key there and then, and the panel shows the address and the steps for each app: there is
 * no separate "make a key" step. With a key on, it says so, and a new key is one more press.
 */
export function connectButton(ai = {}) {
  return `<button type="button" class="${ai.on ? "ow-save" : "ow-action"}" data-mcp-open aria-haspopup="dialog">${ai.on ? "Your key" : "Connect your AI"}</button>`;
}
export function mcpDialog(ai = {}) {
  return `<dialog class="mcp-dialog" data-mcp-dialog data-mcp-on="${ai.on ? "1" : "0"}" aria-labelledby="mcp-title"><div class="ask-head"><p class="ow-tag" id="mcp-title">${esc(MCP_LABEL.toUpperCase())}</p>`
    + `<button type="button" class="ask-close" data-mcp-close aria-label="Close">×</button></div>`
    // what the connector's parts do (lib/mcp, 2026-12-12): read, and keep lists and drafts in Hubricon for the owner's tap
    + `<p class="mcp-lead">Claude, ChatGPT, Gemini or another AI you use connects here, at one address, with your key. It reads your business and can keep lists and drafts for you. It never sends, charges or changes your books.</p>`
    + `<p class="ow-line" data-mcp-state>${esc(ai.on ? ai.said : "Making your key.")}</p>`
    + `<div class="mcp-made" data-mcp-made hidden></div>`
    + `<p class="ow-said" role="status" aria-live="polite" data-mcp-said></p>`
    + `<div class="ow-row"><button type="button" class="ow-save" data-mcp-make${ai.on ? "" : " hidden"}>Make a new key</button>`
    + `<button type="button" class="mcp-off" data-mcp-off${ai.on ? "" : " hidden"}>Turn the key off</button></div></dialog>`;
}
/** The apps for people who write code, set up from the setup file instead: the panel shows the owner's own apps. */
const CODERS = /^(cursor|claude code|vs ?code|windsurf|codex)\b/i;
/** What the panel shows once the key is made: shown once, kept only in the page. */
export function mcpMade(mcp) {
  const copy = (text, label) => `<button type="button" class="ow-save" data-mcp-copy="${esc(text)}">${esc(label)}</button>`;
  return `<p class="ow-tag">YOUR ADDRESS</p><div class="mcp-line"><code class="mcp-code">${esc(mcp.link)}</code>${copy(mcp.link, "Copy")}</div>`
    + `<p class="ow-tag">THEN, IN YOUR AI</p><ul class="mcp-lines">`
    + mcp.lines.filter((l) => !CODERS.test(l.app)).map((l) => `<li><p class="mcp-app">${esc(l.app)}</p><div class="mcp-line"><code class="mcp-code">${esc(l.line)}</code>${copy(l.line, "Copy")}</div></li>`).join("")
    + `</ul><p class="ow-note">Another app? Give it the setup file: the address, the steps and the checks, so it sets itself up.</p>`
    + `<button type="button" class="ow-save" data-mcp-download>Download the setup file</button>`
    + `<p class="ow-note mcp-keep">${esc(mcp.keep)}</p>`;
}

/** The rooms a room key may open: the tabs, then the company menu's; each only once the view holds what it draws. */
const HOLDS = { home: () => true, built: (v) => Boolean(v.yours), wiring: (v) => Boolean(v.wiring) };
/** The two tabs Built took the place of (2026-12-19): an old link to either opens Built. */
const WAS = { yours: "built", record: "built" };

export function ownerPage(view, { room: asked = "home", width, height, phone = false, plan = undefined, alerts = null } = {}) {
  if (view.state === "setup") {
    return `<div class="ow ow-app is-setup${phone ? " is-phone" : ""}" data-room="setup">${topBar(view)}`
      + `<main class="ow-main">${setupScreen(view)}</main></div>`;
  }
  const ai = view.yours?.ai ?? { on: false };
  const room = WAS[asked] ?? asked;
  // an account's page is the tree zoomed in, so the tabs keep Today marked while it is open
  if (room === "account" && "account" in view) {
    return `<div class="ow ow-app${phone ? " is-phone" : ""}" data-room="account">${topBar(view, "account")}`
      + `<main class="ow-main">${accountPage(view, { width, phone })}</main>${mcpDialog(ai)}</div>`;
  }
  // Your business: the map of their business, opened from the top of Built (lib/owner_business.js draws it on the server)
  if (room === "business") {
    const map = view.businessMap?.html ?? `<p class="ow-note" role="status">Opening your map.</p>`;
    return `<div class="ow ow-app${phone ? " is-phone" : ""}" data-room="business">${topBar(view, "business")}`
      + `<main class="ow-main ow-wide">${map}</main>${mcpDialog(ai)}</div>`;
  }
  const known = [...view.rooms, ...(view.menu ?? [])].some((r) => r.key === room);
  const here = known && HOLDS[room]?.(view) ? room : "home";
  const body = here === "built" ? builtRoom(view) : here === "wiring" ? settingsRoom(view, { plan, alerts }) : home(view, { width, height, phone });
  return `<div class="ow ow-app${phone ? " is-phone" : ""}" data-room="${here}">${topBar(view, here)}`
    + `<main class="ow-main">${body}</main>${mcpDialog(ai)}</div>`;
}
