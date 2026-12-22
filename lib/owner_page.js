/**
 * The owner app's markup (docs/history/SPEC.md section 10, task 7a): the frame every room shares and the
 * rooms, as pure functions of lib/owner.js's view. The browser (assets/owner-app.js) and the still
 * frames (scripts/owner-still.mjs) draw the same thing from the same view.
 *
 *   ownerPage(view, { room, width, height, phone }) -> the app's markup
 *
 * Today and Built, and since 2026-12-22 Your business, the map (Hagen, 2026-12-19, "Yes." to "Today, for what's happening, and Built, for what Hubris has made for the
 * business"), along the top bar (docs/build/FDE.md, "What the signed-in screen shows"): Today (what needs the owner,
 * their own lists due today, what is running low, then the tree at the foot) and Built (the gaps they
 * named, the lists they keep with the day each was kept and whose words it came from, the lists ready for them to keep,
 * and one line offering their own AI). Settings (their AI, their files, their plan) sits behind the person's initial, in the company menu. The bar lists only
 * those (lib/owner.js ROOMS and MENU), so nothing leads nowhere. There is no Ask bar; nothing in the app needs an AI
 * (Hagen, 2026-12-13: "Works without AI; the owner's AI amplifies").
 * Until the owner opens Today the app is the one setup screen (section 10.1; since 2026-12-21 the four steps of
 * lib/onboarding.js), with no tabs, since no room is open yet.
 */
import { drawBranch, drawTapestry, levelAt, treeList } from "./tree.js";
import { LABEL as MCP_LABEL, UNDER as MCP_UNDER } from "./owner_mcp_words.js";
import { hubrisState } from "./hubris_state.js";
import { THINGS, fold } from "./ontology.js";
import { needsCard } from "./owner_needs_card.js";
import { firstCard } from "./owner_first_card.js";
import { gapsCard } from "./gaps_card.js";
import { buyingCard } from "./buying_card.js";
import { customersTable, dayShort } from "./customers_table.js";
import { sinceCard } from "./since_card.js";
import { HEAD, keepCard, listShows, named, needSaid, openAt, opens, pathStrip, stageCard } from "./onboarding_page.js";
import { GIVEN, ROLES } from "./access.js";
import { askCard, lastHeard, needAction, nextFor } from "./built_page.js";
import { staffHome } from "./staff_page.js";
import { glyph, listTile, systemLine, tile } from "./icons.js";
import { introCard, introStrip } from "./intro_page.js";
import { waySlots } from "./owner_live_page.js";
import { todayCard } from "./work_page.js";
import { MANY, shelf } from "./shelf_page.js";
import { rulesBuilt, rulesToday } from "./rule_card.js";
import { monthCardHtml, monthLink } from "./month_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** The Range H (BRAND.md): Hubris's mark, inside its ring in the top bar. */
export const MARK = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 11a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v14h14V11a3 3 0 0 1 3-3h5.3a3 3 0 0 1 2.6 1.5l11.6 21a3 3 0 0 1 0 2.9L47.9 54.5a3 3 0 0 1-2.6 1.5H40a3 3 0 0 1-3-3V39H23v14a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3z" fill="currentColor"/></svg>`;

/** The first letter of a name, for the person's initial in the top bar. */
const initialOf = (name) => (String(name ?? "").trim().match(/\p{L}|\p{N}/u)?.[0] ?? "").toUpperCase();

/**
 * The top bar every room shares (docs/build/FDE.md, "What the signed-in screen shows", 2026-12-18): on the left
 * Hubris's mark in its ring, the company's own Hubris by name
 * ("Henderson Supply · Hubris") and its state in words (lib/hubris_state.js); then the three tabs (lib/owner.js
 * ROOMS, along the bottom on a phone); on the right the person's name and initial, which open the company menu
 * (Settings, and signing out). In setup, before the tree is open, only the mark and the name: no tab leads anywhere
 * yet. The ring keeps the pulse's class, so it breathes at rest (lib/motion.js).
 */
export function topBar(view, room = null) {
  const st = hubrisState(view);
  const mark = `<span class="ow-pulse ow-ring is-${st.key}" role="img" aria-label="${esc(`Hubris: ${st.words}`)}">${MARK}</span>`;
  const hub = `<div class="ow-hub">${mark}<div class="ow-hub-w"><p class="ow-business">${esc(view.business)}<span class="ow-hub-n"> · Hubris</span></p>`
    + `<p class="ow-state" data-state-said>${esc(st.words)}</p></div></div>`;
  if (view.state === "setup" || !room) return `<header class="ow-top">${hub}</header>`;
  return `<header class="ow-top">${hub}${tabs(view, room)}${view.rooms.some((r) => r.key === "business") ? FIND : ""}${companyMenu(view, room)}</header>`;
}

/** Search across the whole business, on every screen ("/" goes to it). On a phone it is a button that opens it over the bar. */
const FIND = `<button type="button" class="ow-find-o" data-search-open aria-label="Search your business">${glyph("search")}</button>`
  + `<form class="ow-find" role="search" data-business-search data-search-box><input type="search" name="q" placeholder="Ask a question, or search" aria-label="Search your business" aria-keyshortcuts="/" autocomplete="off"><button type="submit" class="ow-find-go">Search</button></form>`;

/** The tabs. An account's page is Today's tree zoomed in, so Today stays marked while one is open; a built list opened keeps Built marked. */
export function tabs(view, room) {
  const here = room === "account" ? "home" : room === "business" && view.businessMap?.tool && view.rooms.some((r) => r.key === "built") ? "built" : room;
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
    + `<div class="ow-menu-b"><p class="ow-menu-h">${esc(view.business)}</p><ul class="ow-menu-l">${items}${view.intro ? `<li><button type="button" class="ow-menu-i" data-intro-again><b>How to use it</b><span>A few short jobs on your own business</span></button></li>` : ""}</ul>`
    + `<button type="button" class="ow-menu-out" data-sign-out>Sign out</button></div></details>`;
}

/** The files Hubris opens (lib/formats.js), as a file button's accept list. */
export const FILES = ".csv,.tsv,.txt,.xlsx,.xlsm,.xls,.json,.xml,.zip,text/csv,text/plain";

/** A customer's one page, on the map (lib/thing_top.js). An old #account= link opens it too (assets/owner-app.js settle). */
const customerHref = (name) => `#business?${new URLSearchParams({ thing: "customer", key: name })}`;

/** The one action each state gets: the late account, or a file to send. */
function action(a) {
  if (!a) return "";
  if (a.kind === "room") return `<a class="ow-action" href="#${esc(a.room)}">${esc(a.label)}</a>`;
  if (a.kind === "account") return `<a class="ow-action" href="${esc(customerHref(a.account))}">${esc(a.label)}</a>`;
  return `<label class="ow-action"><input type="file" accept="${FILES}" data-upload multiple hidden><span>${esc(a.label)}</span></label>`;
}

/** Is the sentence at the top only what the rows under it say? A file that is late or could not be read is said nowhere else, so it always shows. */
const saidBelow = (view) => Boolean(view.first?.total) && ["live", "quiet"].includes(view.state);

/**
 * Today, read top to bottom as the owner's ten seconds, one minute and full detail: the greeting and the state's
 * sentence (read out, not shown, when the rows under it say the same); the gaps on their map (lib/gaps_card.js), or with none what looks
 * wrong and what is stuck (lib/owner_first_card.js); this week's orders, where there are any; what waits for their yes (lib/owner_needs_card.js); in the first days of a month, what
 * the last one came to (lib/month_page.js); what is theirs to finish and what their people have (lib/work_page.js); their
 * own lists due today and what is running low; then their customers. No total stands on it: an owner has their books for
 * that (BRAND.md v17). What Hubris built is its own tab.
 */
export function home(view, { width = 1120, height = 780, phone = false } = {}) {
  const level = levelAt(1, { phone });
  const svg = drawTapestry(view.tree, { level, width, height, phone });
  const accounts = view.tree.accounts, ordering = view.buying?.state === "orders";
  return `<section class="ow-home" data-state="${view.state}">`
    + `<div class="ow-head"><h1 class="ow-greeting">${esc(view.greeting)}</h1>`
    + `<p class="ow-line${saidBelow(view) ? " is-below" : ""}" data-live>${esc(view.line)}</p>${action(view.action)}<p class="ow-said" role="status" aria-live="polite" data-said></p></div>`
    + introCard(view.intro, { seat: view.seat })
    + (gapsCard(view.gaps, { from: view.first?.from, files: FILES, handled: view.handled, more: view.moreGaps, unpaid: view.unpaidMore, may: view.seat?.full !== false }) || firstCard(view.first, { files: FILES }))
    // then every supplier's order for the week, where there are any to make (lib/buying_card.js)
    + (ordering ? buyingCard(view.buying, { files: FILES }) : "")
    + needsCard(view.needs)
    + sinceCard(view.since)
    + (view.pages?.today ?? "")
    + monthCardHtml(view.month)
    + reportCard(view.report)
    + rulesToday(view.rules) + todayCard(view.work)
    + (ownCard(view.own) || readyCard(view.yours))
    + (ordering ? "" : view.buying ? buyingCard(view.buying, { files: FILES }) : stockCard(view.stock))
    + customersTable(view.tree)
    + (accounts.length ? camera() : "")
    + `<figure class="ow-tree" data-drop data-tree data-w="${width}" data-h="${height}"${phone ? " data-phone" : ""}>${svg}${accounts.length ? treeList(view.tree) : ""}</figure></section>`;
}

export { customersTable };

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
    return head("Your stock", "Know what to order before you're out.")
      + `<p class="ow-note">Send your last stock count, one line an item with how many you have and the day you counted, and I'll say what's low and write the order to each supplier.</p>`
      + (list ? `<p class="ow-tag">Selling most, from your invoices</p><ul class="ow-stock-l">${list}</ul>` : "")
      + `<div>${fileButton("Send a stock count")}</div>` + end;
  }
  if (s.state === "fine") return head("Your stock", "Everything you counted lasts until a new order would arrive.") + `<p class="ow-note">${esc(s.from)}</p>` + end;
  const [first] = s.items;
  const others = s.items.slice(1).map((i) => `<li><b>${esc(i.what)}</b>: about ${i.days} days left, out around ${esc(i.out)}.</li>`).join("");
  const orders = s.orders.map((o) => `<div class="ow-draft-card"><p class="ow-tag">Your order to ${esc(o.supplier)}</p>`
    + `<ul class="ow-stock-l">${o.lines.map((l) => `<li><b>${l.qty.toLocaleString("en-US")}</b> × ${esc(l.what)}</li>`).join("")}</ul>`
    + `<p class="ow-note">Arrives around ${esc(o.arrives)} if it goes today. Up to what lasts until the next one, in whole cases and their minimum.</p>`
    + `<button class="ow-save" type="button" data-stock-copy="${esc(o.text)}">Copy the order</button></div>`).join("");
  return head(`Running low${s.items.length + s.more > 1 ? ` · ${s.items.length + s.more} items` : ""}`, `${esc(first.what)} will be out around ${esc(first.out)}.`)
    + `<p class="ow-note">About ${first.days} days left. ${first.short ? `An order to ${esc(first.supplier)} today arrives around ${esc(first.arrives)}, ${first.late} day${first.late === 1 ? "" : "s"} after you're out, so the sooner it goes the shorter the gap.` : `An order to ${esc(first.supplier)} today arrives around ${esc(first.arrives)}, in time.`}</p>`
    + (others ? `<ul class="ow-stock-l">${others}</ul>` : "")
    + orders + `<p class="ow-note ow-stock-from">${esc(s.from)} Copy an order into an email to the supplier, or read it down the phone.</p>` + end;
}

/**
 * Today's card of the owner's own (docs/build/OWN.md, lib/own.js): what they asked Hubris to keep an eye on, through
 * their own assistant, in their words; each due today with what it shows from their files, the rest named with their day.
 * Every one of them, due or not, is in Built, where it can be taken out.
 */
const ON_TODAY = 8;
export function ownCard(o) {
  if (!o || !(o.due.length || o.later.length)) return "";
  // past a screenful, those with news or someone on them come first and the rest are a line each: none is left out
  const lead = (w) => (w.held ? 3 : w.came ? 2 : w.total ? 1 : 0), due = o.due.length > ON_TODAY ? [...o.due].sort((a, b) => lead(b) - lead(a)) : o.due;
  const more = due.slice(ON_TODAY), line = (w) => `<li><b>${opens(w.name)}</b> · ${w.held || w.needs ? "waiting" : w.total ? w.total.toLocaleString("en-US") : "nobody today"}</li>`;
  const rest = more.length ? `<details class="ow-own-more"><summary>${more.length} more ${more.length === 1 ? "list" : "lists"} today</summary><ul class="ow-stock-l">${more.map(line).join("")}</ul></details>` : "";
  const each = due.slice(0, ON_TODAY).map((w) => {
    const rows = w.rows.slice(0, 3).map((r) => `<li>${r.fresh ? `<span class="ws-state">New</span> ` : ""}${named(r)}: ${esc(r.says)}</li>`).join("");
    // who left it lately (lib/own_watch.js): said, so a name that is gone is not a name the owner thinks they missed
    const left = w.left?.length ? `<p class="ow-note">${esc(`No longer on it: ${w.left.slice(0, 3).join(w.left.some((x) => x.includes(",")) ? "; " : ", ")}${w.left.length > 3 ? ` and ${w.left.length - 3} more` : ""}.`.replace(/\.\.$/, "."))}</p>` : "";
    // held: no version of it works out; recalled: the version before its last change is shown, said so (lib/own.js)
    const body = w.held ? `<p class="ow-note">${esc(w.held)}</p>`
      : (w.recalled ? `<p class="ow-note">${esc(w.recalled)}</p>` : "")
      + (w.needs ? `<p class="ow-note">${esc(needSaid(w.needs))}</p>`
        : w.total ? `<ul class="ow-stock-l">${rows}</ul>${w.total > 3 ? `<p class="ow-note">And ${w.total - 3} more.</p>` : ""}`
        : `<p class="ow-note">Nothing today.</p>`);
    // drawn as the stock card draws an order (assets/hubricon.css .ow-stock .ow-draft-card), so it adds no style of its own
    return `<div class="ow-draft-card" data-own-i>${listTile(w.name)}<p><b>${opens(w.name)}</b>${w.total ? ` · ${w.total}${w.came ? `, ${w.came} new` : ""}` : ""}</p>`
      + `<p class="ow-note">You asked: “${esc(w.asked)}”</p>${body}${left}</div>`;
  }).join("");
  const later = o.later.length ? `<p class="ow-note">Also yours: ${o.later.slice(0, ON_TODAY).map((l) => `${esc(l.name)} (${esc(l.when[0].toLowerCase() + l.when.slice(1))})`).join(", ")}${o.later.length > ON_TODAY ? ` and ${o.later.length - ON_TODAY} more` : ""}.</p>` : "";
  const shown = o.due.reduce((n, w) => n + (w.total ?? 0), 0);
  return `<section class="ow-ready is-on ow-stock ow-own" data-own aria-labelledby="ow-own-h"><div class="ow-ready-w"><p class="ow-tag">Your lists${o.due.length ? ` · ${o.due.length} today` : ""}</p>`
    + `<h2 class="ow-paste-h" id="ow-own-h">${o.due.length ? (shown || o.due.some((w) => w.held) ? "What you asked me to keep an eye on." : "What you asked me to keep an eye on: nothing today.") : "What you asked me to keep an eye on."}</h2>`
    + each + rest + later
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
  const shows = first.total ? `${first.name} shows ${first.total} ${first.total === 1 ? noun : first.nouns ?? `${noun}s`} today${first.rows[0] ? `, ${first.rows[0].who} first` : ""}.` : `${first.name} is one of them.`;
  return `<section class="ow-ready is-on ow-stock ow-own" data-own-ready aria-labelledby="ow-ready-h"><div class="ow-ready-w"><p class="ow-tag">Ready for you · ${ps.length}</p>`
    + `<h2 class="ow-paste-h" id="ow-ready-h">${esc(`${n} ${ps.length === 1 ? "list is" : "lists are"} ready for you, from your own invoices.`)}</h2>`
    + `<p class="ow-note">${esc(`${ps.map((p) => p.name).join(", ").replace(/, ([^,]*)$/, " and $1")}. ${shows}`)}</p>`
    + `<p class="ow-note ow-stock-from"><a href="#built">See them in Built</a>, and keep the ones you want. Keeping one sends nothing.</p></div></section>`;
}

/** On the morning the owner chose: their weekly report (lib/weekly_report.js), and the way to it. A line across the page, and no <section>: the cards under it pair up by counting those (assets/owner.css). */
function reportCard(r) {
  if (!r?.ready) return "";
  return `<div role="region" class="ow-ready is-on ow-stock ow-own" data-report-ready aria-labelledby="ow-report-h"><div class="ow-ready-w"><p class="ow-tag">Weekly report</p><h2 class="ow-paste-h" id="ow-report-h">Your weekly report is ready.</h2>`
    + `<p class="ow-note">${esc(r.lists.join(", "))}. <a href="#business?report=1">Open it</a> to print or download.</p></div></div>`;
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

const fileButton = (label, { accept = FILES, main = false } = {}) =>
  `<label class="ow-file${main ? " is-main" : ""}"><input type="file" accept="${accept}" data-upload multiple hidden><span>${esc(label)}</span></label>`;
/** A file, drawn in the drop box so it reads as the place a file goes. */
const DOC = `<svg class="ow-drop-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.5V4M7.5 8.5L12 4l4.5 4.5M3.5 15v5.5h17V15" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
const later = (key) => `<button type="button" class="ow-later" data-skip="${key}">Skip for now</button>`;
/** Who a stuck owner writes to, by name: the founder's public address (the welcome email's "Reply to this email"). */
const HELP_EMAIL = "hagen.simmons@hubricon.com";

/**
 * Where the invoice export is, in the systems most of them run: one row of choices, and the one picked shows its
 * numbered steps (a radio each, the steps shown by assets/hubricon.css, no script; the first open on arrival). The words are the menus' own;
 * nothing here is pressed for the owner.
 */
const WHERE = [
  ["QuickBooks Online", ["Open Reports and search for Sales by Customer Detail.", "Set the dates to the last 12 months or more, then show the report.", "Export it to Excel, and send that file."]],
  ["QuickBooks Desktop", ["Reports, then Sales, then Sales by Customer Detail.", "Set the dates to the last 12 months or more.", "Excel, then Create New Worksheet, and save the workbook."]],
  ["Xero", ["Open your invoices: Sales, then Invoices, then All.", "Export, as CSV."]],
  ["NetSuite", ["Reports, then Sales, then Sales by Customer Detail.", "Set the dates to the last 12 months or more, then refresh.", "Export it as Excel or CSV."]],
  ["Sage or another", ["Open the invoice history, or the sales detail report, with a line for each item.", "Set it to the last 12 months or more.", "Export it as Excel or CSV."]],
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
      + `${p.opens ? `<span class="ow-note ow-opens">${esc(p.opens)}</span>` : ""}</div>`
      // every other way in, under the file box (lib/owner_live_page.js): hidden until the server says connections are on
      + `<div class="lv-first" data-ways-first hidden><h2 class="st-sec">Or connect your business</h2><p class="ow-note">Do it once and there is no file to send. I only read, and never change anything.</p><ul class="st-rows">${waySlots()}</ul></div>` + whereTo()
      + `<p class="ow-note">Stuck on the export? Write to us at <a href="mailto:${HELP_EMAIL}">${HELP_EMAIL}</a>.</p>`;
  }
  if (p.key === "bank") {
    // a statement is read the moment it is chosen or dropped; the button under the fields saves the fields
    return lead + `<div class="ow-row">${fileButton("Choose a statement or bills")}<span class="ow-note">Each read as soon as you choose it, one file at a time.</span></div>`
      + `<form class="ow-form" data-bank><label class="ow-field"><span>The software you use, one a line</span>`
      + `<textarea name="tools" rows="3" placeholder="Your accounting software&#10;Your ordering app">${esc(p.tools)}</textarea></label>`
      + `<div class="ow-row"><button class="ow-save" type="submit">Save your software</button>${p.skipped ? "" : later("bank")}</div></form>`;
  }
  return lead;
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
  const lead = `<p class="ow-tag">Alerts</p><p class="ow-note">When your lists have someone on them, Hubris tells you on this device: the first morning, each Monday, and any morning somebody new is on one. ${byEmail}</p>`;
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
const builtRow = (n, words, icon) => `<li>${tile(icon)}<b>${n$(n)}</b><span>${esc(words)}</span></li>`;

const dayOf = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** The accounts gone quiet, the biggest by name, and since when. Two lines at most. */
function quietWords(b) {
  const q = b.quietOne;
  if (!q) return b.quiet === 1 ? "account gone quiet." : "accounts gone quiet.";
  return b.quiet === 1 ? `account gone quiet: ${q.name}, last order ${dayOf(q.last)}.`
    : `accounts gone quiet, the biggest ${q.name}, last order ${dayOf(q.last)}.`;
}

/** The same on the owner's own map, where a list of who is late may show nobody yet: an order missed, by whose rhythm, and no more. */
function missedWords(b) {
  const q = b.quietOne, many = b.quiet !== 1;
  return `${many ? "accounts have" : "account has"} missed an order they usually place by now${q ? `${many ? ", the biggest" : ":"} ${q.name}, which orders about every ${q.gap} days and last did on ${dayOf(q.last)}` : ""}.`;
}

/**
 * What the bank and the bills turned up, a line each: what it is, the line that says it, the file it is from. Before
 * they are in, what will show here once they are; once they are in and turned up nothing, nothing.
 */
function foundOf(su) {
  const found = su.found ?? [];
  if (found.length) return `<section class="ow-found"><p class="ow-tag">What Hubris found</p><ul class="ow-found-l">`
    + found.map((f) => `<li><span>${esc(f.k)}</span><b>${esc(f.words)}</b><small>${esc(f.from)}</small></li>`).join("") + `</ul></section>`;
  const bank = su.panels.find((p) => p.key === "bank");
  return bank && !bank.done && !su.billsSaid ? `<section class="ow-found is-empty"><p class="ow-tag">What Hubris found</p>`
    + `<p class="ow-found-e">Add your supplier bills to see any supplier price rise, or a rebate that never came.</p></section>` : "";
}

/** Beside the first step: what the file turns into, counted, on the invented sample. */
function samplePayoff(b) {
  return `<section class="ow-payoff is-sample"><p class="ow-tag">From ${n$(b.lines)} invoice lines</p><div class="ow-payoff-b"><div class="ow-payoff-l"><ul class="ow-built">`
    + builtRow(b.customers, b.customers === 1 ? "customer, with how often they usually order" : "customers, each with how often they usually order", "customer")
    + builtRow(b.items, b.items === 1 ? "item they buy from you" : "items they buy from you", "item")
    + (b.quiet ? builtRow(b.quiet, quietWords(b), "clock") : "")
    + `</ul></div></div></section>`;
}

/** What Hubris has, a line each: the sales, the bank and bills, and the way to add or change either. */
function hasRows(su) {
  const [sales, bank] = su.panels;
  return `<p class="ow-tag">What Hubris has</p><ol class="ow-panels is-rows ow-has">${salesRow(sales, su.sent?.invoices)}${bank.done ? stepOf(bank, { row: true }) : todoRow(bank)}${su.billsSaid ? billsRow(su) : ""}</ol>`;
}

/** The last file of a kind, and the way to take a wrong one back out. */
const sentFile = (x) => (x ? `<p class="ow-note" data-sent>The last one: ${esc(x.name)}, ${n$(x.lines)} ${x.lines === 1 ? "line" : "lines"}. <button class="yr-gap-x" type="button" data-file-out="${esc(x.kind)}" data-name="${esc(x.name)}">Take it out</button></p>` : "");

/** The sales, in: a finished line, and Change takes a newer export, which joins it (lib/file_history.js). */
const salesRow = (p, sent) => `<li class="ow-panel is-row is-done" data-drop><details class="ow-fold"><summary><span class="ow-panel-h"><span class="ow-done">${TICK}<b class="ow-panel-n">${esc(p.name)}</b><span>${esc(p.said)}</span></span><span class="ow-fold-go">Change</span></span></summary>`
  + `<div class="ow-fold-b"><div class="ow-row">${fileButton("Choose a newer invoice export")}<span class="ow-note">It joins the lines already here. Nothing is counted twice.</span></div>${sentFile(sent)}</div></details></li>`;

/** What each optional step adds, in a few words, under its name; in the card beside done rows, only "Optional", on their line. */
const OPTIONAL = { bank: "shows supplier price rises and missed rebates" };

/** A step not in yet, in the checklist: an empty ring, its name, that it can wait, and what adding it asks, behind its link. */
const todoRow = (p) => `<li class="ow-panel is-row is-todo${p.skipped ? " is-skipped" : ""}" data-panel="${p.key}"${p.key === "bank" ? " data-drop" : ""}><details class="ow-fold"><summary>`
  + `<span class="ow-panel-h"><span class="ow-done"><i class="ow-ring" aria-hidden="true"></i><b class="ow-panel-n">${esc(p.name)}</b><span>${p.skipped ? "Left for later" : `Optional${OPTIONAL[p.key] ? `<span class="ow-opt-more"> · ${esc(OPTIONAL[p.key])}</span>` : ""}`}</span></span><span class="ow-fold-go">${esc(p.go ?? "Open it")}</span></span>`
  + `</summary><div class="ow-fold-b">${panelBody(p, { why: true })}</div></details></li>`;

/** The supplier bills, once they are in: a finished row like the others, and Change takes newer bills. */
const billsRow = (su) => `<li class="ow-panel is-row is-done" data-panel="bills" data-drop><details class="ow-fold"><summary>`
  + `<span class="ow-panel-h"><span class="ow-done">${TICK}<b class="ow-panel-n">Your supplier bills</b><span>${esc(su.billsShort)}</span></span><span class="ow-fold-go">Change</span></span>`
  + `</summary><div class="ow-fold-b"><p class="ow-note">${esc(su.billsSaid)}</p><div class="ow-row">${fileButton("Choose newer supplier bills")}<span class="ow-note">They join the lines already here. Nothing is counted twice.</span></div>${sentFile(su.sent?.bills)}</div></details></li>`;

const HELP = `<p class="ow-help">Stuck? Write to us at <a href="mailto:${HELP_EMAIL}">${HELP_EMAIL}</a>.</p>`;
const LIVE = `<p class="ow-count" aria-live="polite" data-count></p><p class="ow-said" role="status" aria-live="polite" data-said></p>`;

/**
 * Beside the steps: before the file, the card it turns into, on the invented sample, said so first; from the file on,
 * what Hubris has, the way into Today for an owner who would rather look round first, the app on their phone, and who
 * to write to.
 */
function setupSide(su, path, staff) {
  if (su.sample) return `<aside class="ow-setup-side"><p class="ow-tag">What you&#39;ll see once your file is in</p>`
    + `<p class="ow-src">An invented example: ${esc(su.sample.business)}&#39;s file.</p>${samplePayoff(su.sample)}</aside>`;
  return `<aside class="ow-setup-side">${hasRows(su)}${LIVE}`
    + (path.stage === "done" ? `<ol class="ow-next"><li class="ow-next-app">${install({ row: true })}</li></ol>` : staff ? "" : `<div class="ow-row"><button class="ow-save" type="button" data-open>Open Today now</button><span class="ow-note">What is left waits in Built.</span></div>`)
    + `${HELP}</aside>`;
}

/**
 * Setup (section 10.1; since 2026-12-21 one path, docs/build/FDE.md "The first hour"): the four steps along the top,
 * the one the owner is on as the headline with the page's one filled button under it, and beside it what Hubris has.
 * Before the file, the file's own step and the card it turns into, on the invented sample.
 */
export function setupScreen(view, { sitting = false } = {}) {
  const su = view.setup, path = view.path, staff = Boolean(view.seat);   // a seat is on the view of someone the owner added
  const [sales, ...rest] = su.panels;
  const open = path.stage !== "file";
  const [headline, lead] = open ? HEAD[path.stage](path) : [su.headline, su.lead];
  const quiet = su.built?.quiet ? `<p class="ow-note"><b>${n$(su.built.quiet)}</b> ${esc(missedWords(su.built))}</p>` : "";
  const allDone = rest.every((p) => p.done);
  return `<section class="ow-setup${open ? " is-open" : ""}" data-state="setup">`
    + `<header class="ow-setup-h"><p class="ow-hello">${esc(su.welcome)}</p><h1 class="ow-welcome">${esc(headline)}</h1><p class="ow-lead">${esc(lead)}</p></header>`
    + pathStrip(path)
    + `<div class="ow-setup-grid"><div class="ow-setup-steps">`
    + (open ? stageCard(path, { sitting, staff, extra: quiet + foundOf(su) })
      // the file's step, then the optional one, a row
      : `<ol class="ow-panels">${stepOf(sales, { opens: su.openNote })}</ol>${LIVE}`
        + `<p class="ow-tag ow-opt-h">${allDone ? "Also added" : "Later, if you like"}</p>`
        + `<ol class="ow-panels is-rows ow-has${allDone ? " is-all" : ""}">${rest.map((p) => (p.done ? stepOf(p, { row: true }) : todoRow(p))).join("")}${su.billsSaid ? billsRow(su) : ""}</ol>`)
    + `</div>${setupSide(su, path, staff)}</div></section>`;
}

// ── The Accounts (section 10.4, task 7d) ──

const BACK = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5L7 10l5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** One account's page: the branch through time above, and two plain columns below it. */
export function accountPage(view, { width = 1120, phone = false } = {}) {
  const a = view.account;
  if (!a) {
    return `<section class="ow-account" data-room-body="account"><a class="ow-back" href="#home" data-back>${BACK}<span>The whole tree</span></a>`
      + `<p class="ow-empty">That customer is not in your files.</p></section>`;
  }
  const svg = drawBranch(a.branch, { width, height: Math.round(phone ? width * 0.6 : Math.min(270, width * 0.25)), phone });
  const facts = a.facts.map((x) => `<div class="ow-fact"><dt>${esc(x.label)}</dt><dd${x.money ? ' class="ow-money"' : ""}>${esc(x.figure)}</dd></div>`).join("");
  const contact = [a.contact.phone, a.contact.email].filter(Boolean).map(esc).join(" · ");
  return `<section class="ow-account" data-room-body="account" data-account="${esc(a.name)}">`
    + `<a class="ow-back" href="#home" data-back>${BACK}<span>The whole tree</span></a>`
    + `<h1 class="ow-greeting">${esc(a.name)}</h1>`
    + `<figure class="ow-branch">${svg}<figcaption class="ow-note" aria-live="polite" data-leaf>Tap a leaf for that order.</figcaption></figure>`
    + `<div class="ow-cols">`
    + `<section><p class="ow-tag">What I see</p><p class="ow-see">${esc(a.see)}</p></section>`
    + `<section><p class="ow-tag">The facts</p><dl class="ow-facts">${facts}</dl>${contact ? `<p class="ow-note">${contact}</p>` : ""}</section>`
    + `</div></section>`;
}

// ── Built (what Hubris made for the owner: docs/build/OWN.md; ready on day one, docs/build/FDE.md) ──

const WORD = ["No", "One", "Two", "Three"];
/** The one line in Built about the owner's own AI: offered, never needed. */
function aiLine(ai) {
  return `<section class="sy-part">${systemLine("hermes")}${ai.on ? `<p class="ow-note yr-ai-l">Your AI: ${esc(ai.said)} Ask it for more lists in your own words; it keeps them here.</p>`
    : `<p class="ow-note yr-ai-l">Use Claude, ChatGPT or another AI? <a href="#wiring">Connect it in Settings</a> and ask for more lists in your own words. Nothing here needs it.</p>`}</section>`;
}

/** Argo's part of Built: whether every list they keep still works out after a change to the parts under it, as each says itself. */
function argoLine(lists) {
  const held = lists.filter((w) => w.held), back = lists.filter((w) => w.recalled && !w.held), many = (l) => `${l.length} ${l.length === 1 ? "list" : "lists"}`, one = lists.length === 1;
  const said = [held.length ? `${many(held)} held: ${held.map((w) => w.name).join(", ")}.` : "", back.length ? `${many(back)} showing the version before the last change: ${back.map((w) => w.name).join(", ")}.` : ""].filter(Boolean).join(" ");
  return `<section class="sy-part">${systemLine("argo")}<p class="ow-note">${esc(said || (one ? "The list you keep is on its latest version, and nothing is held." : `All ${lists.length} lists you keep are on their latest version, and nothing is held.`))}</p></section>`;
}

/**
 * Your gaps, beside the lists (lib/owner_gaps.js; the workspace look, 2026-12-19): what the owner has told Hubris their
 * software leaves them doing by hand, each in their own words with what became of it: built (a list made from it is
 * kept, so it is on Today), ready (a list is ready from it, for them to look at and keep if it is what they meant) or
 * heard (kept as said, with what the owner can do next: lib/built_page.js nextFor). The box where they say the next one
 * is first on the page (askCard). A gap said in the app can be taken out; the call's answers stay.
 */
const upper = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const GAP_STATE = {
  built: { key: "built", chip: "Built", says: (name) => `${name ?? "Your list"}, on Today.` },
  ready: { key: "ready", chip: "Ready", says: (name, missing, guess) => `${name ?? "A list"} is ready. ${guess ? "That is my nearest guess." : "See if it is what you meant."}${missing ? ` ${upper(missing.many)} aren't on your map.` : ""}` },
  heard: { key: "heard", chip: "Heard", says: (name, missing) => (missing ? `${upper(missing.many)} aren't on your map.` : "Nothing is built from it today.") },
};
export function gapsRail(g) {
  const list = g?.list ?? [], asked = lastHeard(g);   // the last one said is asked about beside the box (askCard)
  const row = (x) => {
    const state = GAP_STATE[x.state] ?? GAP_STATE.heard;
    return `<li class="yr-gap is-${state.key}" data-gap="${esc(x.id)}"><span class="ws-state">${state.chip}</span>`
      + `<q class="yr-gap-w">${esc(x.words)}</q><span class="yr-gap-s">${esc(x.when)}${x.when ? " · " : ""}${esc(state.says(x.also && x.name ? `${x.name}, and ${x.also},` : x.name, x.missing, x.guess).replace(/, is ready/, " are ready"))}</span>`
      + (x.missing ? `<a class="yr-gap-x yr-gap-up" href="#business?${esc(new URLSearchParams({ define: "1", name: x.missing.one }))}">Set up ${esc(x.missing.many)} first</a>` : (x.state === "heard" || x.guess) && x !== asked ? nextFor(x) : "")
      + (x.mine ? `<button class="yr-gap-x" type="button" data-gap-drop="${esc(x.id)}" aria-label="Take this gap out">Take it out</button>` : "") + `</li>`;
  };
  // the newest first, and the ones already built folded: what is still open is what the owner came to look at
  const open = list.filter((x) => x.state !== "built").reverse(), built = list.filter((x) => x.state === "built");
  const rows = open.map(row).join(""), done = built.map(row).join("");
  return `<aside class="yr-gaps ws-card" aria-labelledby="yr-gaps-h"><div class="ws-card-h"><p class="ws-label" id="yr-gaps-h">Your gaps</p>`
    + (list.length ? `<p class="ws-label">${g.built} of ${g.total} built</p>` : "") + `</div>`
    + (rows ? `<ul class="yr-gap-l">${rows}</ul>` : done ? "" : `<p class="ow-note yr-gap-0">Nothing said yet. What you tell me is kept here in your own words.</p>`)
    + (done ? `<details class="yr-gap-done"${rows ? "" : " open"}><summary>Built · ${built.length}</summary><ul class="yr-gap-l">${done}</ul></details>` : "") + `</aside>`;
}

/**
 * Built: the owner's gaps down the side (gapsRail), and beside them the lists they keep, each with the day it was kept,
 * whose words it came from (a gap they named, what they asked, or the list ready for them that they kept), what
 * it shows on their latest files and "Take it out"; then the lists ready for them (lib/own_propose.js: built from a gap
 * they said in the app, from what they told Hagen on the demo, then their own top items), each with why, today's names
 * and Keep; then one line offering their own AI, if they use one.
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
  // its names fold under one line; on the shelf the whole card is already folded
  const kept = (w, folds = false) => `<p class="yr-asked">${from(w)}</p>${w.said ? `<p class="ow-note">${esc(w.said)}</p>` : ""}${listShows(w, "Last shown", folds)}`
    + `<div class="ow-row">${needAction(w.needs)}<a class="ow-save" href="${openAt(w.name)}">Open</a>${w.held || w.recalled ? "" : `<a class="ow-save" href="#business?shape=${encodeURIComponent(w.name)}">Change it</a><a class="ow-save" href="#business?${new URLSearchParams({ shape: 1, from: `copy:${w.name}` })}">Copy it</a>`}${w.earlier ? `<button class="ow-save" type="button" data-own-back="${esc(w.name)}">Put back the earlier version</button>` : ""}`
    + `<button class="ow-save" type="button" data-own-drop="${esc(w.name)}">Take it out</button></div>`;
  const lists = y.lists.length > MANY ? shelf(y.lists, (w) => kept(w)) : y.lists.map((w) => `<li class="ow-draft-card yr-list" data-own-i="${esc(w.name)}">${listTile(w.name)}<p class="yr-name"><b>${opens(w.name)}</b>${w.made_at ? `<span class="vd-meta"> · kept ${esc(dayShort(w.made_at))}</span>` : ""}</p>${kept(w, true)}</li>`).join("");
  // what they asked for in their own words, whole; past three, what Hubris found by itself is one tap away
  const found = proposed.filter((p, i) => i >= 3 && !["gap", "discovery"].includes(p.from)), shown = proposed.filter((p) => !found.includes(p));
  const card = (p, i) => keepCard(p, { opens: true, first: i === 0 }), ready = shown.map(card).join("");
  const lead = lists ? "Your lists, worked out fresh on your own invoices. Each shows on Today on the days it says."
    : ready ? `${WORD[proposed.length] ?? proposed.length} ${proposed.length === 1 ? "list is" : "lists are"} ready for you, worked out on your own invoices. Keep the ones you want, and each shows on Today.`
    : "Your lists show here once your invoices are in.";
  // the gaps open with the lists: once the owner's invoices are in (there is nothing to build a gap from before)
  const open = Boolean(y.from);
  const main = `<p class="ow-said" role="status" aria-live="polite" data-yours-said></p>`
    + (ready ? `<section class="yr-try" aria-labelledby="yr-ready-h"><p class="ow-tag" id="yr-ready-h">Ready for you · ${proposed.length}</p>`
      + `<p class="ow-note">Keeping one sends nothing. It shows on Today, worked out fresh from every file you send, and you can take it out any time.</p>`
      + `<ul class="yr-lists">${ready}</ul>${found.length ? `<details class="yr-more"><summary>${found.length} more Hubris found in your files: ${esc(found.map((p) => p.name).join(", "))}</summary><ul class="yr-lists">${found.map(card).join("")}</ul></details>` : ""}</section>` : "")
    + (lists ? `<section class="yr-try" aria-labelledby="yr-kept-h"><p class="ow-tag" id="yr-kept-h">You keep · ${y.lists.length}</p>${y.lists.length > MANY ? lists : `<ul class="yr-lists">${lists}</ul>`}</section>` : "")
    + (y.from && (lists || ready) ? `<p class="ow-note">${esc(y.from)}</p>` : "")
    + (y.lists.length || !view.seat ? `<div class="sy-parts">${y.lists.length ? argoLine(y.lists) : ""}${view.seat ? "" : aiLine(y.ai)}</div>` : "");
  // the ways in and the map every list stands on, under them, with the rules and the pages
  const r = view.report, report = r ? `<a class="ws-card ob-open" href="#business?report=1">${tile("calendar")}<span class="ws-label">Weekly report</span><span class="ob-open-t">${r.can ? "Put the lists you pick into one report, ready on the morning you choose, to print or download." : `${esc(r.lists.join(", "))}. Ready every ${r.name} morning.`}</span><span class="ob-open-go" aria-hidden="true">→</span></a>` : "";
  const map = y.from ? `<div class="bt-opens"><a class="ws-card ob-open" href="#business">${tile("map")}<span class="ws-label">Your business, mapped</span><span class="ob-open-t">Every customer, order, item and supplier in your files, how each connects, and the file lines each comes from.</span><span class="ob-open-go" aria-hidden="true">→</span></a><a class="ws-card ob-open" href="#business?shape=1">${tile("edit")}<span class="ws-label">Build a tool</span><span class="ob-open-t">Pick what it is about, what it shows and what it works out, and see it on your own numbers as you go.</span><span class="ob-open-go" aria-hidden="true">→</span></a>${monthLink}${report}</div>` : "";
  const two = y.from || view.pages?.built ? `<div class="bt-two">${y.from ? rulesBuilt(view.rules) : ""}${view.pages?.built ?? ""}</div>` : "";
  return `<section class="ow-yours" data-room-body="built"><header class="sy-head">${systemLine("hubris")}<h1 class="ow-greeting">Built</h1><p class="ow-line">${esc(lead)}</p></header>`
    + (open ? `${askCard(y.gaps, y.tries)}<div class="yr-cols">${gapsRail(y.gaps)}<div class="yr-main">${main}</div></div>` : main) + map + two + `</section>`;
}

// ── Settings (section 10.7, task 7f; one line each since 2026-12-12) ──

function plate(r) {
  return `<li class="wr-plate" data-root="${esc(r.key)}" data-health="${esc(r.health)}"><p class="wr-name">${esc(r.name)}</p><p class="wr-said">${esc(r.said)}</p>${sentFile(r.sent)}</li>`;
}

/** YOUR PLAN, drawn from GET /api/owner?plan=1 (the app fills it; the still frames hand it in). */
export function planPanel(plan, say = null) {
  const head = (note = "") => `${tile("payment")}<div class="st-h"><p class="st-k">Your plan</p>${note ? `<p class="st-v">${note}</p>` : ""}</div>`;
  if (!plan) return head(`${esc(say ?? "No card on file for this business yet. We set it up with you on the call.")} <a href="mailto:${HELP_EMAIL}">${HELP_EMAIL}</a>`);
  const links = [
    plan.can.card ? `<button class="ow-save" type="button" data-plan-do="card">Update card</button>` : "",
    plan.can.pause ? `<button class="ow-save" type="button" data-plan-do="pause">Pause for a month</button>` : "",
    plan.can.cancel ? `<button class="ow-later" type="button" data-plan-cancel>Cancel</button>` : "",
  ].join("");
  return `${head()}<dl class="ow-facts">`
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
    + `<label class="ow-yes"><input type="file" accept="${FILES}" data-upload multiple hidden><span>${esc(r.fix.label)}</span></label></li>`);
  return items.length ? `<section class="wr-needs" aria-labelledby="wr-needs-h"><p class="ow-tag" id="wr-needs-h">Needs you · ${items.length}</p><ul>${items.join("")}</ul></section>` : "";
}

/** What is not on file yet and what sending it would bring, and how old the stock count is. */
const sendMore = (w) => (w.counted ? `<p class="ow-note">${esc(w.counted)}</p>` : "")
  + (w.more?.length ? `<details class="st-more"><summary>What else you can send</summary><ul>${w.more.map((m) => `<li><b>${esc(m.name)}</b>: ${esc(m.brings)}.</li>`).join("")}</ul></details>` : "");

/** The files Settings lists: the three Hubris reads, each with how old it is. */
const FILE_ROOTS = ["invoices", "bills", "bank"];

/**
 * Settings: one line each, in this order: every way to connect their business, their files last (what is on file, the day
 * it reaches and what else to send), then their AI (connected or not, and the way to connect it, where the key is turned off too) and their plan; then their sign-in (the passkeys that open
 * the business), then this device's alerts, once the server has them switched on.
 */
export function settingsRoom(view, { plan = undefined, alerts = null } = {}) {
  // someone the owner added: their own passkeys, and for a manager the files; the rest is the owner's
  if (view.seat) return staffSettings(view);
  const w = view.wiring;
  const ai = view.yours?.ai ?? { on: false, said: "Not connected yet." };
  const files = w.roots.filter((r) => FILE_ROOTS.includes(r.key));
  return `<section class="ow-wiring" data-room-body="wiring"><h1 class="ow-greeting">Settings</h1>`
    + fileFixes(files)
    // every way in on one screen: a file, always, and above it what the server says can be connected (lib/owner_live_page.js)
    + `<h2 class="st-sec">Connect your business</h2><p class="ow-note">However your numbers are kept, I only read them.</p><ul class="st-rows" data-ways>${waySlots()}`
    + `<li class="st-row" data-st="files">${tile("file")}<div class="st-h"><p class="st-k">Your files</p>${files.length ? `<p class="st-v">Send this week's invoices each week. A newer file joins what is here, and a line already here is counted once.</p><ul class="wr-plates">${files.map(plate).join("")}</ul>` : `<p class="st-v">None on file yet.</p>`}${sendMore(w)}</div>`
    + `<label class="ow-save"><input type="file" accept="${FILES}" data-upload multiple hidden><span>Send a file</span></label>`
    + `<p class="ow-said" role="status" aria-live="polite" data-said></p></li></ul>`
    + `<h2 class="st-sec">Your account</h2><ul class="st-rows">`
    + `<li class="st-row" data-st="ai">${tile("words")}<div class="st-h"><p class="st-k">Your AI</p><p class="st-v">${esc(ai.on ? ai.said : `If you use one: Claude, ChatGPT, Gemini or another. ${MCP_UNDER} Nothing in the app needs it.`)}</p></div>${connectButton(ai)}</li>`
    + `<li class="st-row" data-plan>${plan === undefined ? `${tile("payment")}<div class="st-h"><p class="st-k">Your plan</p><p class="st-v">Reading your plan.</p></div>` : planPanel(plan)}</li>`
    // the owner's passkeys (lib/sign_in_server.js): filled in once /api/signin lists them; hidden in a sitting
    + `<li class="st-row" data-st="signin" data-passkeys hidden></li>`
    // who else may open the business, and who saw what (lib/people.js): filled in once the server lists them
    + `<li class="st-row" data-st="people" data-people hidden></li>`
    // hidden until the server says alerts are switched on (a VAPID key); then the device's own state is drawn
    + `<li class="st-row" data-alerts${alerts ? "" : " hidden"}>${alertsPanel(alerts ?? "reading")}${install()}</li>`
    + `</ul></section>`;
}

function staffSettings(view) {
  const files = (view.wiring?.roots ?? []).filter((r) => FILE_ROOTS.includes(r.key));
  return `<section class="ow-wiring" data-room-body="wiring"><h1 class="ow-greeting">Settings</h1>${fileFixes(files)}<ul class="st-rows">`
    + `<li class="st-row"><div class="st-h"><p class="st-k">Your role</p><p class="st-v">${esc(ROLES[view.seat.role]?.name)}. The owner says what it opens.</p></div></li>`
    + (files.length ? `<li class="st-row" data-st="files"><div class="st-h"><p class="st-k">Files</p><ul class="wr-plates">${files.map(plate).join("")}</ul></div><label class="ow-save"><input type="file" accept=".csv,.txt,text/csv,text/plain" data-upload multiple hidden><span>Send a file</span></label><p class="ow-said" role="status" aria-live="polite" data-said></p></li>` : "")
    + `<li class="st-row" data-st="signin" data-passkeys hidden></li></ul></section>`;
}

/**
 * Settings' YOUR PEOPLE (docs/build/ACCESS.md): everyone the owner has added, each with a role and whether they see
 * costs and prices; a form to add one; and the newest lines of who saw what.
 */
const roleOptions = (now) => GIVEN.map((r) => `<option value="${r}"${r === now ? " selected" : ""}>${esc(ROLES[r].name)}</option>`).join("");
const seesBoxes = (costs, prices) => `<label class="pp-c"><input type="checkbox" name="prices"${prices ? " checked" : ""}> Sees prices</label><label class="pp-c"><input type="checkbox" name="costs"${costs ? " checked" : ""}> Sees costs</label>`;
export function peoplePanel({ people = [], log = [] } = {}) {
  const rows = people.map((p) => `<li class="pp-row"><form class="pp-f" data-person="${esc(p.id)}"><p class="pp-n"><b>${esc(p.name)}</b><span>${esc(p.email)}</span></p>`
    + `<select name="role" aria-label="${esc(p.name)}'s role">${roleOptions(p.role)}</select>${seesBoxes(p.sees_costs, p.sees_prices)}`
    + `<button type="submit" class="ow-save">Save</button><button type="button" class="ow-later" data-person-remove="${esc(p.id)}">Remove</button></form></li>`).join("");
  const seen = log.map((l) => `<tr><td class="st-num">${esc(seenAt(l.at))}</td><td>${esc(l.email ?? "Setup, before the first sign-in")}</td><td>${esc(seenSaid(l))}</td><td>${esc(l.hidden?.length ? cap(l.hidden.join(" and ")) : "Nothing")}</td></tr>`).join("");
  return `${tile("people")}<div class="st-h"><p class="st-k">Your people</p><p class="st-v">Add someone and they open this with their own sign-in, at hubricon.com/app. Hubricon sends them nothing, so tell them yourself. A change holds from the next thing they open.</p></div>`
    + (rows ? `<ul class="pp-l">${rows}</ul>` : "")
    + `<form class="pp-f pp-add" data-person-add><label class="ob-in"><span class="ob-in-l">Name</span><input name="name" maxlength="80" required autocomplete="off"></label>`
    + `<label class="ob-in"><span class="ob-in-l">Work email</span><input name="email" type="email" maxlength="254" required autocomplete="off"></label>`
    + `<label class="ob-in"><span class="ob-in-l">Role</span><select name="role">${roleOptions("sales")}</select></label>${seesBoxes(ROLES.sales.costs, ROLES.sales.prices)}`
    + `<button type="submit" class="ow-save">Add</button><p class="ow-note" data-role-said>${esc(ROLES.sales.means)}</p></form>`
    + `<p class="pp-said" role="status" aria-live="polite" data-people-said></p>`
    + (seen ? `<details class="pp-log"><summary>Who saw what</summary><div class="ws-scroll"><table class="st-keys"><thead><tr><th>When</th><th>Who</th><th>What they opened</th><th>Hidden from them</th></tr></thead><tbody>${seen}</tbody></table></div></details>` : "");
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const seenAt = (iso) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const SEEN = { today: "Today", plan: "Your plan", map: "The map", search: "A search", file: "Sent a file", take_out: "Took a file back out", own: "Changed the lists", rule: "Changed a rule", rules: "The rules", gap: "Changed the gaps", join: "Answered a join", told: "What you've told Hubris", list: "A list in Built", memory: "Changed what Hubris remembers", proposal: "Answered a proposed change", live: "Your connections", changes: "Filled in many at once", work: "Changed who has what", papers: "The papers", month: "What a month came to", page: "A page", pages: "Changed the pages", paper: "Sent or changed a paper", report: "The weekly report" };
const DOWNLOADED = { report: "the weekly report", list: "the list" };
function seenSaid({ what, kind, key }) {
  const t = THINGS[kind];
  if (what === "search") return `Searched for "${key}"`;
  if (what === "list" && key) return `The list: ${key}`;
  if (what === "page" && key) return `The page: ${key}`;
  if (what === "download") return `Downloaded ${DOWNLOADED[kind] ?? `every ${t?.name.toLowerCase() ?? String(kind).replace(/_/g, " ")}`}${key ? ` ${key}` : ""}`;
  if (what === "work" && key) return `Changed who has what on: ${key}`;
  if (what === "print") return `To print, ${String(kind).replace(/_/g, " ")}${key ? `: ${key}` : ""}`;
  if (what === "kind" && t) return `Every ${t.name.toLowerCase()}`;
  if ((what === "thing" || what === "act") && t) return `${what === "act" ? "Changed " : ""}${what === "act" ? t.name.toLowerCase() : t.name}: ${key}`;
  return SEEN[what] ?? what;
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
  return `${tile("key")}<div class="st-h"><p class="st-k">Sign-in</p><p class="st-v">${list.length ? `${list.length === 1 ? "One passkey opens" : `${list.length} passkeys open`} your business. Each opens with its device's face, fingerprint or screen lock. Remove one you no longer have.` : "No passkey opens your business yet. Add one, and this device opens it with your face, your fingerprint or its screen lock."}</p></div>`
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
  return `<dialog class="mcp-dialog" data-mcp-dialog data-mcp-on="${ai.on ? "1" : "0"}" aria-labelledby="mcp-title"><div class="ask-head"><p class="ow-tag" id="mcp-title">${esc(MCP_LABEL)}</p>`
    + `<button type="button" class="ask-close" data-mcp-close aria-label="Close">×</button></div>`
    // what the connector's parts do (lib/mcp, 2026-12-12): read, and keep lists and drafts in Hubricon for the owner's tap
    + `${systemLine("hermes")}<p class="mcp-lead">Claude, ChatGPT, Gemini or another AI you use connects here, at one address, with your key. It reads your business and can keep lists and drafts for you. It never sends, charges or changes your books.</p>`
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
  return `<p class="ow-tag">Your address</p><div class="mcp-line"><code class="mcp-code">${esc(mcp.link)}</code>${copy(mcp.link, "Copy")}</div>`
    + `<p class="ow-tag">Then, in your AI</p><ul class="mcp-lines">`
    + mcp.lines.filter((l) => !CODERS.test(l.app)).map((l) => `<li><p class="mcp-app">${esc(l.app)}</p><div class="mcp-line"><code class="mcp-code">${esc(l.line)}</code>${copy(l.line, "Copy")}</div></li>`).join("")
    + `</ul><p class="ow-note">Another app? Give it the setup file: the address, the steps and the checks, so it sets itself up.</p>`
    + `<button type="button" class="ow-save" data-mcp-download>Download the setup file</button>`
    + `<p class="ow-note mcp-keep">${esc(mcp.keep)}</p>`;
}

/** The rooms a room key may open: the tabs, then the company menu's; each only once the view holds what it draws. */
const HOLDS = { home: () => true, built: (v) => Boolean(v.yours), wiring: (v) => Boolean(v.wiring || v.seat) };
/** The two tabs Built took the place of (2026-12-19): an old link to either opens Built. */
const WAS = { yours: "built", record: "built" };

export function ownerPage(view, { room: chosen = "home", width, height, phone = false, plan = undefined, alerts = null, sitting = false, introNow = null } = {}) {
  if (view.state === "setup") {
    return `<div class="ow ow-app is-setup${phone ? " is-phone" : ""}" data-room="setup">${topBar(view)}`
      + `<main class="ow-main">${setupScreen(view, { sitting })}</main></div>`;
  }
  const ai = view.yours?.ai ?? { on: false };
  const room = WAS[chosen] ?? chosen;
  // an account's page is the tree zoomed in, so the tabs keep Today marked while it is open
  if (room === "account" && "account" in view) {
    return `<div class="ow ow-app${phone ? " is-phone" : ""}" data-room="account">${topBar(view, "account")}${introStrip(view.intro, introNow)}`
      + `<main class="ow-main">${accountPage(view, { width, phone })}</main>${view.seat ? "" : mcpDialog(ai)}</div>`;
  }
  // Your business: the map of their business, opened from the top of Built (lib/owner_business.js draws it on the server)
  if (room === "business") {
    const map = view.businessMap?.html ?? `<p class="ow-note" role="status">Opening your map.</p>`;
    return `<div class="ow ow-app${phone ? " is-phone" : ""}" data-room="business">${topBar(view, "business")}${introStrip(view.intro, introNow)}`
      + `<main class="ow-main ow-wide">${map}</main>${view.seat ? "" : mcpDialog(ai)}</div>`;
  }
  const known = [...view.rooms, ...(view.menu ?? [])].some((r) => r.key === room);
  const here = known && HOLDS[room]?.(view) ? room : "home";
  const body = here === "built" ? builtRoom(view) : here === "wiring" ? settingsRoom(view, { plan, alerts }) : view.seat?.map ? staffHome(view) : home(view, { width, height, phone });
  return `<div class="ow ow-app${phone ? " is-phone" : ""}" data-room="${here}">${topBar(view, here)}${here === "home" ? "" : introStrip(view.intro, introNow)}`
    + `<main class="ow-main">${body}</main>${view.seat ? "" : mcpDialog(ai)}</div>`;
}
