/**
 * The owner app's markup (docs/build/SPEC.md section 10, task 7a): the frame every room shares and
 * Home, as pure functions of lib/owner.js's view. The browser (assets/owner-app.js) and the still
 * frames (scripts/owner-still.mjs) draw the same thing from the same view.
 *
 *   ownerPage(view, { room, width, height, phone }) -> the app's markup
 *
 * The rail lists only the rooms that exist (lib/owner.js ROOMS), so no emblem leads nowhere.
 * Until the owner opens Today the app is the one setup screen (section 10.1, task 7b, redrawn
 * 2026-12-09): the welcome, the three steps and what Hubris built, with no rail, since no room is open yet.
 */
import { drawBranch, drawPath, drawRings, drawTapestry, drawWiring, levelAt, treeList } from "./tree.js";
import { rosette } from "./rosette.js";
import { FEED_ROWS } from "./owner_calls.js";
import { LABEL as MCP_LABEL, UNDER as MCP_UNDER } from "./owner_mcp_words.js";
import { TEXT_MAX } from "./text_order.js";
import { orderScreen } from "./order_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** The Range H (BRAND.md): the logo at the top of the rail. */
export const MARK = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M13 12h5a2 2 0 0 1 2 2v15.5h24V14a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v36a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V34.5H20V50a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V14a2 2 0 0 1 2-2z" fill="currentColor"/><circle class="mark-dot" cx="36" cy="32" r="7.5" fill="var(--blue)"/></svg>`;

/** One small engraved emblem per room. */
const EMBLEMS = {
  home: `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round">`
    + `<path d="M14.6 28.5c.6-4 .6-8 .2-12M17.4 28.5c-.6-4-.6-8-.2-12"/><path d="M15 17c-3-2-6-2.5-9-1.5M17 17c3-2 6-2.5 9-1.5M15.6 14c-1.5-3-1.5-6 .4-9.5M16.4 14c2-2.5 4.5-4 7.5-4.5M15.2 15c-2.5-2-5-3-8-3"/>`
    + `<path d="M4 28.5h24" stroke-width=".7"/><path d="M15 24.5h2M14.9 22h2.2M14.8 19.5h2.4" stroke-width=".5"/></svg>`,
  // a small engraved rosette: the mark every sealed call carries
  calls: `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">`
    + `<circle cx="16" cy="16" r="11.5" stroke-width="1.1"/><circle cx="16" cy="16" r="3" stroke-width=".9"/>`
    + `<path d="M16 4.5c2.6 3.6 2.6 7.4 0 11.5c-2.6-4.1-2.6-7.9 0-11.5zM27.5 16c-3.6 2.6-7.4 2.6-11.5 0c4.1-2.6 7.9-2.6 11.5 0zM16 27.5c-2.6-3.6-2.6-7.4 0-11.5c2.6 4.1 2.6 7.9 0 11.5zM4.5 16c3.6-2.6 7.4-2.6 11.5 0c-4.1 2.6-7.9 2.6-11.5 0z" stroke-width=".6"/></svg>`,
  // the trunk cut across: rings round the pith, and the bark
  // below ground: the ground line, and roots spreading down to their plates
  wiring: `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">`
    + `<path d="M3 9.5h26" stroke-width="1.1"/><path d="M13.5 3.5c0 3 .4 5 -.5 6M18.5 3.5c0 3 -.4 5 .5 6" stroke-width="1"/>`
    + `<path d="M16 10c-1 5 -6 8 -10 14M16 10c.4 6 .2 10 0 15M16 10c1 5 6 8 10 14" stroke-width=".9"/>`
    + `<path d="M4 26.5h4M14 27.5h4M24 26.5h4" stroke-width="1.2"/></svg>`,
  // stepping stones winding up to the foot of a trunk
  audience: `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">`
    + `<path d="M3 11.5h26" stroke-width="1"/><path d="M23 4c0 4 .3 6 -1 7.5M27 4c0 4 -.3 6 1 7.5" stroke-width="1"/>`
    + `<ellipse cx="8" cy="26" rx="5.5" ry="2" stroke-width="1.1"/><ellipse cx="15.5" cy="20.5" rx="3.8" ry="1.4" stroke-width="1"/><ellipse cx="21" cy="15.5" rx="2.4" ry=".9" stroke-width=".9"/></svg>`,
  verdict: `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">`
    + `<circle cx="16" cy="16" r="12.5" stroke-width="1.3"/><circle cx="16" cy="16" r="9.6" stroke-width=".7"/><circle cx="16" cy="16.3" r="6.8" stroke-width=".7"/>`
    + `<circle cx="16.2" cy="16.2" r="4" stroke-width=".7"/><circle cx="16.2" cy="16.2" r="1.3" stroke-width=".7"/><path d="M16 3.5v4M28.5 16h-4M16 28.5v-4M3.5 16h4" stroke-width=".4"/></svg>`,
};

export function rail(view, room) {
  const rooms = view.rooms.map((r) => `<a class="ow-room${r.key === room ? " is-here" : ""}" href="#${r.key}" data-room="${r.key}"${r.key === room ? ' aria-current="page"' : ""}>`
    + `${EMBLEMS[r.key] ?? ""}<span class="ow-room-name">${esc(r.name)}</span></a>`).join("");
  return `<nav class="ow-rail" aria-label="Rooms"><a class="ow-mark" href="#home" aria-label="Hubricon">${MARK}</a>${rooms}</nav>`;
}

export function topBar(view) {
  return `<header class="ow-top"><p class="ow-business">${esc(view.business)}</p>`
    // what Hubris has just sent, said once beside the pulse the first time the owner sees it (task 16b)
    + `<span class="ow-acted" role="status" aria-live="polite" data-acted></span>`
    // the pulse said in words beside it, so a dot in the corner is never left to guess at
    + `<span class="ow-pulse-k" aria-hidden="true">${view.state === "loading" ? "Reading your file" : "Hubris is on"}</span>`
    + `<span class="ow-pulse${view.state === "loading" ? " is-reading" : ""}" role="img" aria-label="${view.state === "loading" ? "Hubris is reading your file" : "Hubris is on"}"><i></i></span></header>`;
}

/** The one action each state gets: the moves waiting for a yes, the late account, or a file to send. */
function action(a) {
  if (!a) return "";
  if (a.kind === "room") return `<a class="ow-action" href="#${esc(a.room)}">${esc(a.label)}</a>`;
  if (a.kind === "account") return `<a class="ow-action" href="#account=${esc(encodeURIComponent(a.account))}">${esc(a.label)}</a>`;
  return `<label class="ow-action"><input type="file" accept=".csv,.txt,text/csv,text/plain" data-upload hidden><span>${esc(a.label)}</span></label>`;
}

/** Home: the greeting, the state's sentence and action, and the tree at the level a glance can read. */
export function home(view, { width = 1120, height = 780, phone = false } = {}) {
  const level = levelAt(1, { phone });
  const svg = drawTapestry(view.tree, { level, width, height, phone });
  const accounts = view.tree.accounts;
  const ord = view.wiring?.ordering;
  const first = Boolean(ord && !ord.on && ord.preview);
  return `<section class="ow-home" data-state="${view.state}">`
    + `<div class="ow-head"><h1 class="ow-greeting">${esc(view.greeting)}</h1>`
    + `<p class="ow-line" data-live>${esc(first ? (view.action ? `First, turn on your ordering page below. ${view.line}` : "First, turn on your ordering page below.") : view.line)}</p>${action(view.action)}<p class="ow-said" role="status" aria-live="polite" data-said></p></div>`
    + (ord?.on ? waitingMoves(view.calls) + readyCard(ord) : readyCard(ord) + waitingMoves(view.calls, { after: first }))
    + stockCard(view.stock)
    + ownCard(view.own)
    + pastePanel(view.paste)
    + (accounts.length ? camera(accounts) : "")
    + `<figure class="ow-tree" data-drop data-tree data-w="${width}" data-h="${height}"${phone ? " data-phone" : ""}>${svg}${accounts.length ? treeList(view.tree) : ""}</figure></section>`;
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
      + `<p class="ow-note">You asked: \u201c${esc(w.asked)}\u201d</p>${body}</div>`;
  }).join("");
  const later = o.later.length ? `<p class="ow-note">Also yours: ${o.later.map((l) => `${esc(l.name)} (${esc(l.when[0].toLowerCase() + l.when.slice(1))})`).join(", ")}.</p>` : "";
  const shown = o.due.reduce((n, w) => n + (w.total ?? 0), 0);
  return `<section class="ow-ready is-on ow-stock ow-own" data-own aria-labelledby="ow-own-h"><div class="ow-ready-w"><p class="ow-tag">YOURS${o.due.length ? ` · ${o.due.length} TODAY` : ""}</p>`
    + `<h2 class="ow-paste-h" id="ow-own-h">${o.due.length ? (shown ? "What you asked me to keep an eye on." : "What you asked me to keep an eye on: nothing today.") : "What you asked me to keep an eye on."}</h2>`
    + each + later
    + `<p class="ow-note ow-stock-from">${esc(o.from)} To add one, change one or take one away, ask Claude or ChatGPT with Hubricon connected, in your own words.</p></div></section>`;
}

/** The camera's controls over the tree (section 10.2, Use): go to an account by name, closer, farther, the whole tree. */
function camera(accounts) {
  const names = [...accounts].map((a) => a.name).sort((a, b) => a.localeCompare(b));
  return `<div class="ow-cam"><h2 class="ow-tree-h">Your customers</h2><form class="ow-find" data-find role="search" aria-label="Go to an account on the tree">`
    + `<label for="ow-find-q">GO TO AN ACCOUNT</label><input id="ow-find-q" name="q" list="ow-find-names" autocomplete="off" placeholder="Its name">`
    + `<datalist id="ow-find-names">${names.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist><button type="submit">Go</button></form>`
    + `<div class="ow-zoom" role="group" aria-label="The camera"><button type="button" data-zoom="out" aria-label="Farther out" disabled>−</button>`
    + `<button type="button" data-zoom="in" aria-label="Closer in">+</button><button type="button" data-whole disabled>The whole tree</button></div>`
    + `<p class="ow-said" role="status" aria-live="polite" data-find-said></p>`
    + `<p class="ow-key">Each branch is a customer. Its figure is their sales over the last twelve months.</p></div>`;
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
      + `<p class="ow-note">Stuck on the export? Write to Hagen at <a href="mailto:${HELP_EMAIL}">${HELP_EMAIL}</a>.</p>`;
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
 * The Wiring's ALERTS (section 8, task 7g-2), for this device, as the browser reports it: reading,
 * off, on, blocked (the owner said no to the browser's question), iphone (Safari outside the Home
 * Screen app, where alerts can't be turned on) or unsupported. Drawn by assets/owner-app.js.
 */
export function alertsPanel(state, { sitting = false } = {}) {
  // in a setup sitting nobody has signed in from the owner's address yet, and no alert is emailed before that
  // (lib/owner_push.js): the panel says when email starts
  const byEmail = sitting
    ? "Each one is in Activity too. Once you have signed in with the link in your email, it comes by email while no device has alerts on."
    : "Each one is in Activity too, and comes by email while no device has alerts on.";
  const lead = `<p class="ow-tag">ALERTS</p><p class="ow-note">When a call lands or a move needs your yes, Hubris tells you on this device. ${byEmail}</p>`;
  const body = {
    reading: `<p class="ow-note">Checking this device.</p>`,
    off: `<button type="button" class="ow-action" data-alerts-on>Turn on alerts</button>`,
    on: `<p class="ow-line">Alerts are on for this device.</p><button type="button" class="ow-save" data-alerts-off>Turn them off</button>`,
    blocked: `<p class="ow-line">This browser is set to block alerts from Hubricon. Allow them in its settings for this site, then come back here.</p>`,
    iphone: `<p class="ow-line">On an iPhone, alerts come to the Hubricon app on your Home Screen. In Safari, tap Share, then Add to Home Screen, and turn them on from there.</p>`,
    unsupported: sitting
      ? `<p class="ow-line">This browser can't show alerts. Each one is in Activity, and comes to your email once you have signed in.</p>`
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
const dollars = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The accounts gone quiet, the biggest by name: since when, and the note Hubris writes it. Two lines at most. */
function quietWords(b) {
  const q = b.quietOne;
  if (!q) return b.quiet === 1 ? "account gone quiet. Hubris writes it a note for your yes." : "accounts gone quiet. Hubris writes each a note for your yes.";
  return b.quiet === 1 ? `account gone quiet: ${q.name}, last order ${dayOf(q.last)}. Hubris writes it a note for your yes.`
    : `accounts gone quiet, the biggest ${q.name}, last order ${dayOf(q.last)}. Hubris writes each a note for your yes.`;
}

/**
 * One customer's ordering page, drawn as their phone shows it: whose it is and which of how many over the frame, then
 * the business's name, their last order's first lines, its total and its button, a picture of it, not a button here.
 */
function miniPage(p, customers, business) {
  if (!p) return "";
  return `<figure class="ow-mini"><figcaption class="ow-mini-cap"><span>What ${esc(p.account)} sees</span>${customers > 1 ? `<span>1 of ${n$(customers)}</span>` : ""}</figcaption>`
    + `<div class="ow-mini-ph">${business ? `<p class="ow-mini-biz">${esc(business)}</p>` : ""}`
    + `<p class="ow-mini-k">YOUR LAST ORDER</p><ul>${p.lines.map((l) => `<li><span>${esc(l.name)}</span><b>${esc(String(l.qty))}</b></li>`).join("")}`
    + `${p.more ? `<li class="ow-mini-more"><span>and ${p.more} more</span></li>` : ""}</ul>`
    + `<p class="ow-mini-t"><span>${dollars(p.total)}</span></p><span class="ow-mini-b" aria-hidden="true">Repeat last order</span></div></figure>`;
}

/**
 * Once the invoices are in, in place of their step: what Hubris has, a line each; what it built from them, counted, the
 * account gone quiet by name, and one customer's page beside the count; then what the bank and bills turned up, a line
 * each. The way in is under the headline. Before, beside the first step, the same card on the invented sample.
 */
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

function payoff(su, { sample = false, business = "" } = {}) {
  const b = sample ? su.sample : su.built;
  const [sales, bank, rules] = su.panels;
  const line = (p) => (p.done ? stepOf(p, { row: true }) : todoRow(p));
  const has = () => salesRow(sales) + line(bank) + (su.billsSaid ? billsRow(su) : "") + line(rules);
  const head = sample ? `<p class="ow-tag">FROM ${n$(b.lines)} INVOICE LINES</p>`
    : `<p class="ow-tag">WHAT HUBRIS HAS</p><ol class="ow-panels is-rows ow-has">${has()}</ol>`;
  return `<section class="ow-payoff${sample ? " is-sample" : ""}"${sample ? "" : ' data-panel="sales"'}>${head}<div class="ow-payoff-b"><div class="ow-payoff-l">${sample ? "" : `<p class="ow-tag">WHAT HUBRIS BUILT FROM THEM</p>`}<ul class="ow-built">`
    + builtRow(b.customers, b.customers === 1 ? "customer, with their last order ready to repeat" : "customers, each with their last order ready to repeat")
    + builtRow(b.items, b.items === 1 ? "item on your ordering page" : "items on your ordering page")
    + (b.quiet ? builtRow(b.quiet, quietWords(b)) : "")
    + `</ul>${sample ? "" : foundOf(su)}</div>${miniPage(b.page, b.customers, sample ? b.business : business)}</div></section>`;
}

/** What the owner does on Today once the ordering page is on (the button above says the first): the two that start the money. */
const NEXT = [
  ["Send your best customers their link.", "From your own phone. Nothing goes to anyone until you do."],
  ["Check the notes Hubris writes.", "In your name, from your email. The ones your rules hold wait for your yes; the rest wait a day, so you can stop them."],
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

const HELP = `<p class="ow-help">Stuck? Write to Hagen at <a href="mailto:${HELP_EMAIL}">${HELP_EMAIL}</a>.</p>`;
const LIVE = `<p class="ow-count" aria-live="polite" data-count></p><p class="ow-said" role="status" aria-live="polite" data-said></p>`;

/**
 * Beside the steps: before the file, the card it turns into, on the invented sample, said so first; once it is in, what
 * comes next on Today, ending with the app on their phone, then the two optional steps as rows, and who to write to.
 */
function setupSide(su, rest) {
  if (su.sample) return `<aside class="ow-setup-side"><p class="ow-tag">WHAT YOU&#39;LL SEE ONCE YOUR FILE IS IN</p>`
    + `<p class="ow-src">An invented example: ${esc(su.sample.business)}&#39;s file.</p>${payoff(su, { sample: true })}</aside>`;
  return `<aside class="ow-setup-side"><p class="ow-tag">THEN, ONCE IT&#39;S ON</p><ol class="ow-next">`
    + NEXT.map(([t, line]) => `<li><b>${esc(t)}</b><span>${esc(line)}</span></li>`).join("") + `<li class="ow-next-app">${install({ row: true })}</li></ol>`
    + `${LIVE}${HELP}</aside>`;
}

/**
 * Setup, on the call (section 10.1, amended 2026-12-09): the outcome as the headline, under the owner's name; the one
 * step it needs first, as the page's one filled button, and the two optional steps under it; beside them the card the
 * file turns into, on the invented sample. Once the invoices are in: what Hubris built from them and the way in, the
 * whole of the main column; beside it what comes next on Today and the optional steps, a row each.
 */
export function setupScreen(view) {
  const su = view.setup;
  const [sales, ...rest] = su.panels;
  const open = su.canOpen && su.built;
  const allDone = rest.every((p) => p.done);
  // once the invoices are in, the way in sits under the headline, the same place whatever else is done: it names the
  // first thing Today asks (its card's "Turn on my ordering page"), and what it does not do
  const go = open ? `<div class="ow-open ow-setup-go"><button class="ow-action" type="button" data-open>Turn on your ordering page →</button>`
    + `<p class="ow-note">Your customers see nothing until you send them the link.</p></div>` : "";
  return `<section class="ow-setup${open ? " is-open" : ""}" data-state="setup">`
    + `<header class="ow-setup-h"><p class="ow-hello">${esc(su.welcome)}</p><h1 class="ow-welcome">${esc(su.headline)}</h1><p class="ow-lead">${esc(su.lead)}</p>${go}</header>`
    + `<div class="ow-setup-grid"><div class="ow-setup-steps">`
    // on a phone the preview pushes the way in off the screen, so it shows once more under the preview
    + (open ? payoff(su, { business: view.business }) + `<div class="ow-open ow-setup-again"><button class="ow-action" type="button" data-open>Turn on your ordering page →</button></div>`
      // the file's step, then the two optional ones, a row each
      : `<ol class="ow-panels">${stepOf(sales, { opens: su.openNote })}</ol>${LIVE}`
        + `<p class="ow-tag ow-opt-h">${allDone ? "ALSO ADDED" : "LATER, IF YOU LIKE"}</p>`
        + `<ol class="ow-panels is-rows ow-has${allDone ? " is-all" : ""}">${rest.map((p) => (p.done ? stepOf(p, { row: true }) : todoRow(p))).join("")}</ol>`)
    + `</div>${setupSide(su, rest)}</div></section>`;
}

// ── Type an order for me (lib/text_order.js): a buyer's text, email or voicemail, read into an order ──

const cents$ = (c) => `$${(Math.round(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The box: paste what a customer sent, and Hubris types the order up at that account's own prices. */
export function pastePanel(p) {
  if (!p) return "";
  return `<section class="ow-paste" data-paste aria-labelledby="ow-paste-h">`
    + `<p class="ow-tag">AN ORDER BY TEXT, EMAIL OR VOICEMAIL</p>`
    + `<h2 class="ow-paste-h" id="ow-paste-h">Paste it. Hubris types it up.</h2>`
    + `<p class="ow-note">A text, an email, or what a voicemail said. Hubris reads it against your own invoices and writes your reply.</p>`
    + `<form class="ow-form" data-paste-read><label class="ow-field"><span>What the customer sent</span>`
    + `<textarea name="text" rows="3" maxlength="${TEXT_MAX}" placeholder="${esc(p.shown ? "Paste the message here" : (p.example ?? ""))}"></textarea></label>`
    + `<div class="ow-row"><button class="ow-save" type="submit">Type it up</button></div></form>`
    + exampleCard(p.shown)
    + `<div class="ow-draft" data-paste-draft aria-live="polite"></div></section>`;
}

/** The finished example under the empty box: their own items at their own prices, and the reply. Never an order. */
function exampleCard(x) {
  if (!x) return "";
  return `<div class="ow-draft-card is-example" data-paste-example><p class="ow-tag">AN EXAMPLE, MADE FROM YOUR OWN ITEMS</p>`
    + `<p class="ow-dmsg">“${esc(x.text)}”</p>`
    + `<ol class="ow-dls">${x.lines.map((l) => `<li class="ow-dl is-shown"><span class="ow-dq-n">${l.qty}</span><span class="ow-dl-name">${esc(l.name)}</span>`
      + `<span class="ow-dl-at">${cents$(l.cents)} each<b>${cents$(l.qty * l.cents)}</b></span></li>`).join("")}</ol>`
    + `<p class="ow-dtotal"><span>${esc(x.account)}'s prices. Arrives ${esc(x.delivery)}</span><b>${cents$(x.total)}</b></p>`
    + `<p class="ow-dreply-k">The reply, ready to send from your phone</p><p class="ow-dreply">${esc(x.reply)}</p>`
    + `<p class="ow-note">Paste a real one in the box above.</p></div>`;
}

const lineNote = (l) => [l.from === "usual" ? "No number in the message: their usual." : l.from === "last order" ? "From their last order." : "",
  l.first ? "First time for them: the last price you charged anyone." : ""].filter(Boolean).join(" ");

/** The order as Hubris read it: the account, each line at its own price, what it asks, what it left out, the reply. */
export function draftCard(d, accounts = []) {
  const list = d.account ? accounts : d.candidates;
  const pick = `<label class="ow-field ow-pick"><span>${d.account ? (d.named ? "From the message" : "For") : "Which customer sent it?"}</span>`
    + `<select name="account" data-paste-account>${d.account ? "" : `<option value="" selected disabled>Pick the customer</option>`}`
    + list.map((a) => `<option${a === d.account ? " selected" : ""}>${esc(a)}</option>`).join("") + `</select></label>`;
  if (!d.account) return `<div class="ow-draft-card">${pick}</div>`;
  const lines = d.lines.map((l, i) => `<li class="ow-dl"><input class="ow-n" type="number" inputmode="numeric" min="1" max="999" step="1" value="${l.qty}" `
    + `aria-label="How many: ${esc(l.name)}" data-paste-qty="${i}"><span class="ow-dl-name">${esc(l.name)}${lineNote(l) ? `<small>${esc(lineNote(l))}</small>` : ""}</span>`
    + `<span class="ow-dl-at">${cents$(l.cents)} each<b>${cents$(l.qty * l.cents)}</b></span><button class="ow-dl-x" type="button" data-paste-drop="${i}" aria-label="Take out ${esc(l.name)}">×</button></li>`).join("");
  const asks = d.ask.map((a, i) => `<li class="ow-dq"><span>“${esc(a.said)}”: which one?</span>`
    + a.options.map((o, j) => `<button class="ow-save" type="button" data-paste-pick="${i}:${j}">${esc(o.name.split(",")[0])}</button>`).join("")
    + `<button class="ow-save" type="button" data-paste-skip="${i}">Neither</button></li>`).join("");
  const open = d.ask.length && d.lines.length ? `<p class="ow-note">Pick which one above, or Neither, before it goes in today's orders. The reply asks them for you.</p>` : "";
  const unread = d.unread.length
    ? `<p class="ow-note ow-dunread">Not in the order: ${d.unread.map((u) => `“${esc(u)}”`).join(", ")}. Nothing you've sold before goes by that name, so add it by hand if you sell it.</p>` : "";
  const empty = d.lines.length ? "" : `<p class="ow-note">No item from your invoices in this message yet.</p>`;
  return `<div class="ow-draft-card">${pick}`
    + (asks ? `<ul class="ow-dqs">${asks}</ul>` : "")
    + (d.lines.length ? `<ol class="ow-dls">${lines}</ol><p class="ow-dtotal"><span>Arrives ${esc(d.delivery)}</span><b>${cents$(d.total)}</b></p>` : empty) + unread + open
    + (d.reply ? `<label class="ow-field"><span>Your reply, to send from your phone</span><textarea readonly rows="3" data-paste-reply>${esc(d.reply)}</textarea></label>` : "")
    + `<div class="ow-row">${d.lines.length ? `<button class="ow-yes" type="button" data-paste-place${d.ask.length ? " disabled" : ""}>Add to today's orders</button>` : ""}`
    + (d.reply ? `<button class="ow-save" type="button" data-paste-copy>Copy the reply</button>` : "") + `</div>`
    + `<p class="ow-note" role="status" aria-live="polite" data-paste-said></p></div>`;
}

/** Placed: the order's number, where it went, and the reply still to send. */
export function placedCard(p, reply = null) {
  return `<div class="ow-draft-card is-placed"><p class="ow-done">${TICK}<span>Order ${esc(p.number)} for ${esc(p.account)}, ${cents$(p.total)}, arriving ${esc(p.delivery)}. `
    + `It's in today's orders and on their branch.</span></p>`
    + (reply ? `<label class="ow-field"><span>Your reply, to send from your phone</span><textarea readonly rows="3" data-paste-reply>${esc(reply)}</textarea></label>`
      + `<div class="ow-row"><button class="ow-save" type="button" data-paste-copy>Copy the reply</button><button class="ow-save" type="button" data-paste-again>Paste another</button></div>`
      : `<div class="ow-row"><button class="ow-save" type="button" data-paste-again>Paste another</button></div>`)
    + `<p class="ow-note" role="status" aria-live="polite" data-paste-said></p></div>`;
}

// ── The Calls (section 10.3, task 7c) ──

const said = (parts) => parts.map((p) => (p.money ? `<b class="ow-money">${esc(p.money)}</b>` : esc(p.t))).join("");

/** "lines 6,658 to 6,830 (12 lines)", or the one line. */
function linesSaid(lines) {
  if (!lines?.length) return "";
  const n = (x) => Number(x).toLocaleString("en-US");
  const lo = Math.min(...lines), hi = Math.max(...lines);
  return lines.length === 1 ? `line ${n(lo)}` : `lines ${n(lo)} to ${n(hi)} (${lines.length} lines)`;
}

function feedRow(r, i) {
  const ros = r.fingerprint ? rosette(r.fingerprint, { size: 40, landed: r.landed }) : `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" stroke-width="1"/></svg>`;
  const ev = r.evidence;
  const evidence = r.booking ? `<div class="ow-ev" id="ev-${esc(r.id)}" hidden>` + (r.booking.note ? `<p>Their note: ${esc(r.booking.note)}</p>` : "")
      + `<p>${esc(r.booking.says)}</p></div>`
    : r.order ? `<div class="ow-ev" id="ev-${esc(r.id)}" hidden><ul class="ow-order-lines">${r.order.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`
      + (r.order.left?.length ? `<p>Left out: ${esc(r.order.left.join(", "))}.</p>` : "") + (r.order.note ? `<p>Note: ${esc(r.order.note)}</p>` : "") + `</div>` : `<div class="ow-ev" id="ev-${esc(r.id)}" hidden>`
    + (ev.file ? `<p>It rests on ${esc(ev.file)}, ${esc(linesSaid(ev.lines))}.</p>` : "")
    + `<p>The range I called: <b class="ow-money">${esc(ev.range)}</b> in the 30 days after it went out.</p>`
    + (ev.rule ? `<p>${esc(ev.rule)}</p>` : "")
    + (ev.made ? `<p>It made <b class="ow-money">${esc(ev.made)}</b>. ${esc(ev.how)}</p>` : "")
    + `</div>`;
  return `<li class="ow-call" data-call="${esc(r.id)}"${i >= FEED_ROWS ? " hidden data-later" : ""}>`
    + `<button class="ow-call-head" type="button" aria-expanded="false" aria-controls="ev-${esc(r.id)}" data-open-call>`
    + `<span class="ow-ros">${ros}</span><span class="ow-call-text"><span class="ow-call-said">${said(r.parts)}</span>`
    + `<span class="ow-call-meta">${esc(r.badge)} · ${esc(r.dayTag)} · ${esc(r.stateWords)}</span></span></button>${evidence}</li>`;
}

function feedColumn(c) {
  if (!c.feed.rows) return `<div class="ow-feed"><p class="ow-empty">${esc(c.empty)}</p></div>`;
  let i = 0;
  const days = c.feed.days.map((d) => {
    const rows = d.rows.map((r) => feedRow({ ...r, dayTag: d.tag }, i++)).join("");
    return `<h2 class="ow-day"${i - d.rows.length >= FEED_ROWS ? " hidden data-later" : ""}>${esc(d.tag)}</h2><ol class="ow-calls-day">${rows}</ol>`;
  }).join("");
  return `<div class="ow-feed">${days}${c.feed.rows > FEED_ROWS ? `<button class="ow-later" type="button" data-earlier>Earlier</button>` : ""}</div>`;
}

function card(k) {
  const shares = k.proven.shares.length ? `<ul class="ow-shares">${k.proven.shares.map((s) => `<li><span>${esc(s.who)}</span><b class="ow-money">${esc(s.money)}</b></li>`).join("")}</ul>` : "";
  return `<article class="ow-card" data-card="${k.side}"><p class="ow-tag">${esc(k.tag)}</p>`
    + `<div class="ow-card-front"><p class="ow-story">${esc(k.story)}</p><button class="ow-save" type="button" data-turn="${k.side}">See what it made you</button></div>`
    + `<div class="ow-card-back" hidden><p class="ow-proven"><b class="ow-money">${esc(k.proven.money)}</b> ${esc(k.proven.says)}.</p>`
    + `<p class="ow-note">${esc(k.proven.how)}</p>${shares}</div></article>`;
}

/**
 * One planned move: what, the range called, why, and Yes and No when it waits for one (Stop this when it doesn't).
 * On Today (at: its place among those waiting) it is numbered, and its rule stands alone: the heading says it waits.
 */
function moveItem(m, at) {
  const rule = at ? (m.why ? `Your rule: ${m.why}` : "") : (m.why ? `Your rule: ${m.why} ${m.when}` : m.when);
  return `<li class="ow-move" data-move="${esc(m.id)}">${at ? `<p class="ow-move-n">${at.n} of ${at.of}</p>` : ""}<p class="ow-move-what">${esc(m.move)}</p>`
    + `<p class="ow-move-exp">Hubris expects <b class="ow-money">${esc(m.range)}</b> from it in the next 30 days.</p>`
    + (m.words ? `<div class="ow-move-note"><p class="ow-dreply-k">The note${m.who ? ` to ${esc(m.who)}` : ""}, in your name</p><p class="ow-dreply">${esc(m.words)}</p></div>` : "")
    + (rule ? `<p class="ow-note">${esc(rule)}</p>` : "") + `<div class="ow-row">`
    + (m.needsYes
      ? `<button class="ow-yes" type="button" data-answer="yes" data-call="${esc(m.id)}">Yes</button><button class="ow-save" type="button" data-answer="no" data-call="${esc(m.id)}">No</button>`
      : `<button class="ow-save" type="button" data-answer="stop" data-call="${esc(m.id)}">Stop this</button>`)
    + `</div></li>`;
}

function comingUp(c) {
  if (!c.coming.length) return `<section class="ow-coming"><p class="ow-tag">COMING UP</p><p class="ow-note">Nothing planned right now. New moves show here before they go.</p></section>`;
  return `<section class="ow-coming"><p class="ow-tag">COMING UP</p><ul class="ow-moves">${c.coming.map((m) => moveItem(m)).join("")}</ul></section>`;
}

/** How many waiting moves Home shows before it points to The Calls for the rest. */
export const HOME_MOVES = 3;

/**
 * Home's waiting moves (a grader's finding, 2026-12-07: the stale prices, the late payers and the quiet accounts were
 * behind a button): the first HOME_MOVES that wait for a yes, each answered right here, as in The Calls.
 */
export function waitingMoves(c, { after = false } = {}) {
  const w = (c?.coming ?? []).filter((m) => m.needsYes);
  if (!w.length) return "";
  const more = w.length - HOME_MOVES;
  return `<section class="ow-waiting${after ? " is-after" : ""}" aria-labelledby="ow-waiting-h"><p class="ow-tag" id="ow-waiting-h">${after ? "THEN, " : ""}WAITING FOR YOUR YES</p>`
    + `<ul class="ow-moves">${w.slice(0, HOME_MOVES).map((m, i) => moveItem(m, { n: i + 1, of: w.length })).join("")}</ul>`
    + (more > 0 ? `<a class="ow-more" href="#calls">The other ${more} in Activity</a>` : "") + `</section>`;
}

/** The Calls: the feed on the left, the three cards and Coming up on the right (one column on a phone). */
export function callsRoom(view) {
  const c = view.calls;
  return `<section class="ow-callsroom" data-room-body="calls"><h1 class="ow-greeting">Activity</h1>`
    + `<div class="ow-calls-grid">${feedColumn(c)}<aside class="ow-side">${c.cards.map(card).join("")}${comingUp(c)}</aside></div></section>`;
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
  const moves = a.coming.map(moveItem).join("");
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

// ── The Verdict (section 10.5, task 7e) ──

const groups = (hex) => (String(hex ?? "").match(/.{1,8}/g) ?? []).join(" ");

function verdictRow(c) {
  const meta = [`Called ${esc(c.called)}`, c.made ? `Made <b class="ow-money">${esc(c.made)}</b>` : null, c.made ? esc(c.grade) : null, `<b>${esc(c.verdict)}</b>`].filter(Boolean);
  const cert = `<div class="vd-cert" id="cert-${esc(c.id)}" hidden>`
    + `<div class="vd-cert-seal">${rosette(c.fingerprint, { size: 168, landed: c.landed })}</div>`
    + `<div class="vd-cert-body"><p class="ow-tag">THE CERTIFICATE</p><p class="vd-cert-words">${esc(c.words)}</p><dl class="ow-facts">`
    + `<div class="ow-fact"><dt>SEALED</dt><dd>${esc(c.sealed)}</dd></div>`
    + `<div class="ow-fact"><dt>CALLED</dt><dd>${esc(c.called)}</dd></div>`
    + `<div class="ow-fact"><dt>MADE</dt><dd${c.made ? ' class="ow-money"' : ""}>${esc(c.made ?? c.verdict)}</dd></div>`
    + (c.made ? `<div class="ow-fact"><dt>GRADE</dt><dd>${esc(c.grade)}</dd></div>` : "")
    + `</dl><p class="vd-fp"><span class="ow-tag">FINGERPRINT</span> <code>${esc(groups(c.fingerprint))}</code></p>`
    + (c.file ? `<p class="ow-note">It rests on ${esc(c.file)}${c.lines.length ? `, ${esc(linesSaid(c.lines))}` : ""}.</p>` : "")
    + `<p class="ow-note">${esc(c.window)}</p>${c.how ? `<p class="vd-how">${esc(c.how)}</p>` : ""}</div></div>`;
  return `<li class="vd-row" data-vd-row="${esc(c.id)}" data-state="${esc(c.state)}">`
    + `<button class="vd-head" type="button" aria-expanded="false" aria-controls="cert-${esc(c.id)}" data-vd-open="${esc(c.id)}">`
    + `<span class="ow-ros">${rosette(c.fingerprint, { size: 40, landed: c.landed })}</span>`
    + `<span class="ow-call-text"><span class="ow-call-said">${esc(c.words)}</span><span class="vd-meta">${meta.join(" · ")}</span></span></button>${cert}</li>`;
}

/** The Verdict: the line in the Hubricon band, the rings and the list side by side, then the Record's two doors. */
export function verdictRoom(view, { width = 1120, phone = false } = {}) {
  const v = view.verdict;
  const said = v.line
    ? `${esc(`${v.line.calls} call${v.line.calls === 1 ? "" : "s"}. ${v.line.landed} landed. ${v.line.missed} missed.`)} <b class="ow-money">${esc(v.line.money)}</b> ${esc(`proven since ${v.line.since}.`)}`
    : v.list.length ? esc("Every call below is sealed. Each is graded 30 days after it goes out.") : esc("Each call Hubris makes is sealed here the moment it is made, before anything is done about it.");
  const size = Math.round(phone ? Math.min(width - 24, 420) : Math.min(540, width * 0.46));
  const rings = v.rings.length ? `<figure class="vd-trunk">${drawRings(v.rings, { size, phone })}<figcaption class="ow-note">One ring a month, the newest outside. Tap a seal to see its call.</figcaption></figure>` : "";
  const list = v.list.length ? `<ol class="vd-list">${v.list.map(verdictRow).join("")}</ol>` : "";
  return `<section class="ow-verdict" data-room-body="verdict"><h1 class="ow-greeting">Scorecard</h1>`
    + `<div class="hb-band"><p class="vd-line">${said}</p>${v.pending ? `<p class="ow-note">${esc(v.pending)}</p>` : ""}</div>`
    + (rings || list ? `<div class="vd-grid">${rings}${list}</div>` : "")
    + `<footer class="vd-foot"><div class="ow-row"><button class="ow-yes" type="button" data-download>${esc(v.download.label)}</button>`
    + `<a class="ow-save" href="${esc(v.verify.href)}" target="_blank" rel="noopener">${esc(v.verify.label)}</a></div>`
    + `<p class="ow-note" role="status" aria-live="polite" data-download-said>${esc(v.download.note)}</p></footer></section>`;
}

// ── The Wiring (section 10.7, task 7f) ──

function plate(r) {
  return `<li class="wr-plate" data-root="${esc(r.key)}" data-health="${esc(r.health)}"><p class="wr-name">${esc(r.name)}</p><p class="wr-said">${esc(r.said)}</p></li>`;
}

/** "Take this over": the button, then the two sentences and the yes, opened in place. */
function takeOver(r) {
  return `<button class="ow-save" type="button" aria-expanded="false" aria-controls="why-${esc(r.key)}" data-takeover-open>${esc(r.takeOver.label)}</button>`
    + `<div class="wr-why" id="why-${esc(r.key)}" hidden><p>${esc(r.takeOver.why)}</p>`
    + `<button class="ow-yes" type="button" data-takeover="${esc(r.key.replace(/^tool:/, ""))}">Yes, take it over</button><p class="ow-note" role="status" aria-live="polite" data-takeover-said></p></div>`;
}

/** YOUR PLAN, drawn from GET /api/owner?plan=1 (the app fills it; the still frames hand it in). */
export function planPanel(plan, say = null) {
  if (!plan) return `<p class="ow-tag">YOUR PLAN</p><p class="ow-note">${esc(say ?? "No card on file for this business yet. Hagen sets it up with you on the call.")}</p>`;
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

const WEEKDAYS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [7, "Sun"]];

/** How many links out before Home stops asking for more: past this, The Wiring holds the rest. */
export const READY_LINKS = 3;

/**
 * Home's ordering card (section 11): before the page is on, the page the biggest customer would open, built from the
 * owner's own invoices, beside the switch; once it is on and fewer than READY_LINKS links are out, the customers who
 * order most, each with the button that sends their link from the owner's phone. Then it steps aside.
 */
export function readyCard(o) {
  if (!o) return "";
  if (!o.on) {
    const p = o.preview;
    if (!p) return "";
    const days = WEEKDAYS.map(([n, d]) => `<label class="op-day"><input type="checkbox" name="days" value="${n}"${o.days.includes(n) ? " checked" : ""}><span>${d}</span></label>`).join("");
    return `<section class="ow-ready" data-ordering aria-labelledby="ow-ready-h"><div class="ow-ready-w">`
      + `<p class="ow-tag">FIRST: YOUR ORDERING PAGE<span class="ow-tag-more"> · BUILT FROM YOUR INVOICES</span></p>`
      + `<h2 class="ow-paste-h" id="ow-ready-h">Your customers order in two taps, not a phone call.</h2>`
      + `<p class="ow-note">This is ${esc(p.account)}'s page: their usual items at their own prices, and Repeat last order, on a private link you text them from your phone. `
      + `Every customer gets their own.</p></div>`
      + `<figure class="dm-phone ow-ready-phone"><div class="dm-phone-body"><div class="dm-phone-screen"><div class="or" inert>${orderScreen(p)}</div></div></div>`
      + `<figcaption class="ow-note">What ${esc(p.account)} would see, at their own prices.</figcaption></figure>`
      + `<div class="ow-ready-f"><form class="op-form" data-ordering-on><details class="ow-ready-more"${o.phone ? "" : " open"}>`
      + `<summary><span>${esc(o.plan ?? "").replace(/(\d{3}-\d{3}-\d{4})/g, '<span class="ow-nw">$1</span>')}</span><span class="ow-ready-change">Change</span></summary><div class="op-form ow-ready-fields"><fieldset><legend>Delivery days</legend><div class="op-days">${days}</div></fieldset>`
      + `<label class="op-field"><span>Cut-off for next-day orders</span><input type="time" name="cutoff" value="${esc(o.cutoff)}" required></label>`
      + `<label class="op-field"><span>The number your buyers call</span><input type="tel" name="phone" value="${esc(o.phone)}" autocomplete="tel" required></label>`
      + `<label class="op-field op-wide"><span>Your business's postal address, for the emails your buyers get (it can wait)</span>`
      + `<input type="text" name="postal" value="${esc(o.postal ?? "")}" autocomplete="street-address"></label>`
      + `</div></details><button class="ow-yes" type="submit">Turn on my ordering page</button>`
      + `<p class="ow-note">Nothing goes to anyone until you send a link. Next: your best customers, each with a button that sends their link from your phone.</p></form>`
      + `<p class="ow-note" role="status" aria-live="polite" data-ordering-said></p></div></section>`;
  }
  if (!o.top?.length || o.top.filter((t) => t.live).length >= READY_LINKS) return "";
  const rows = o.top.map((t) => `<li class="op-buyer"><span class="ow-ready-who"><span class="ow-ready-name" title="${esc(t.account)}">${esc(t.account)}</span><small>${t.orders} orders in six months</small></span>`
    + `<span class="op-acts"><button class="ow-save" type="button" data-order-share="${esc(t.account)}">${t.live ? "Send it again" : "Send their link"}</button></span></li>`).join("");
  return `<section class="ow-ready is-on" data-ordering aria-labelledby="ow-ready-h"><div class="ow-ready-w"><p class="ow-tag">YOUR ORDERING PAGE IS ON</p>`
    + `<h2 class="ow-paste-h" id="ow-ready-h">Send your best customers their link.</h2>`
    + `<p class="ow-note">Each link opens that customer's own page. Start with the ones who order most: your phone's share sheet opens, or the link is copied to paste into a text.</p>`
    + `<ul class="op-list">${rows}</ul><p class="ow-note" role="status" aria-live="polite" data-ordering-said></p></div></section>`;
}

/**
 * YOUR ORDERING PAGE (section 11, task 11c): off, one screen to turn it on (delivery days, the cut-off, the phone
 * buyers call, the postal address every email to a buyer carries, items to hide); on, each buyer's link to share
 * from this phone or revoke, the buyers' standing orders with Stop (task 15b), out of stock in one tap, and the
 * orders as a file.
 */
export function orderingPanel(o) {
  if (!o) return "";
  const days = WEEKDAYS.map(([n, d]) => `<label class="op-day"><input type="checkbox" name="days" value="${n}"${o.days.includes(n) ? " checked" : ""}><span>${d}</span></label>`).join("");
  const hide = o.products.map((p) => `<li><label><input type="checkbox" name="hidden" value="${esc(p.item)}"${p.hidden ? " checked" : ""}> ${esc(p.name)}</label></li>`).join("");
  const form = `<form class="op-form" data-ordering-on><fieldset><legend>Delivery days</legend><div class="op-days">${days}</div></fieldset>`
    + `<label class="op-field"><span>Cut-off for next-day orders</span><input type="time" name="cutoff" value="${esc(o.cutoff)}" required></label>`
    + `<label class="op-field"><span>The number your buyers call</span><input type="tel" name="phone" value="${esc(o.phone)}" autocomplete="tel" required></label>`
    + `<label class="op-field op-wide"><span>Your business's postal address: no email goes to a buyer without it</span><input type="text" id="op-postal" name="postal" value="${esc(o.postal ?? "")}" autocomplete="street-address"></label>`
    + `<details class="op-hide"><summary>Items to hide (${o.products.filter((p) => p.hidden).length})</summary><ul>${hide}</ul></details>`
    + `<button class="ow-yes" type="submit">${o.on ? "Save" : "Turn on my ordering page"}</button></form>`;
  if (!o.on) return `<p class="ow-tag">YOUR ORDERING PAGE</p><p class="ow-note">Your buyers order from you in two taps, at their own prices, from a link you send from your phone. ${esc(o.said)}</p>`
    + form + `<p class="ow-note" role="status" aria-live="polite" data-ordering-said></p>`;
  const buyers = o.buyers.map((b) => `<li class="op-buyer"><span>${esc(b.account)}</span><span class="op-acts">`
    + `<button class="ow-save" type="button" data-order-share="${esc(b.account)}">${b.live ? "Share link" : "Make a link"}</button>`
    + (b.live ? `<button class="ow-save" type="button" data-order-revoke="${esc(b.account)}">Revoke</button>` : "") + `</span></li>`).join("");
  const standing = (o.standing ?? []).map((x) => `<li class="op-st"><div><p><b>${esc(x.account)}</b> · ${esc(x.words)}</p><p class="ow-note">${esc(x.lines.join(", "))}</p><p class="ow-note">${esc(x.says)}</p></div>`
    + `<button class="ow-save" type="button" data-standing-stop="${esc(x.id)}" data-account="${esc(x.account)}">Stop</button></li>`).join("");
  const stock = o.products.filter((p) => !p.hidden).map((p) => `<li class="op-item"><span>${esc(p.name)}</span>`
    + `<button class="ow-save" type="button" data-order-out="${esc(p.item)}" aria-pressed="${p.out}">${p.out ? "Out of stock" : "In stock"}</button></li>`).join("");
  return `<p class="ow-tag">YOUR ORDERING PAGE</p><p class="ow-note">${esc(o.said)}</p>`
    + `<p class="ow-note">${o.postal ? `Your postal address: ${esc(o.postal)}. ` : ""}${esc(o.mail)}</p>`
    + `<p class="ow-note" role="status" aria-live="polite" data-ordering-said></p>`
    + `<details class="op-sec"><summary>Your buyers' links (${o.buyers.filter((b) => b.live).length} live)</summary><ul class="op-list">${buyers}</ul></details>`
    + `<details class="op-sec"${o.standing?.length ? " open" : ""}><summary>Standing orders (${o.standing?.length ?? 0})</summary>`
    + (standing ? `<ul class="op-list">${standing}</ul>` : `<p class="ow-note">None yet. A buyer sets one up from their ordering page, and it goes in on its own before each cut-off.</p>`) + `</details>`
    + `<details class="op-sec"><summary>Out of stock today (${o.products.filter((p) => p.out).length})</summary><ul class="op-list">${stock}</ul></details>`
    + `<details class="op-sec"${o.postal ? "" : " open"}><summary>Days, cut-off, postal address and hidden items</summary>${form}</details>`
    + `<div class="ow-row"><button class="ow-save" type="button" data-orders-export>Download the orders (.csv)</button></div>`;
}

/**
 * What needs the owner, first, each with what it changes and its button: a file gone stale or unreadable, a tool
 * still charging that Hubris could do instead, and a missing postal address (a jump to its field).
 */
function needsYou(w) {
  const name = (s) => s.charAt(0) + s.slice(1).toLowerCase();
  const said = (r) => r.health === "stale" ? `${r.said.replace(/^Stale\. /, "")} Until the new one is in, Hubris works from that one.` : r.said.replace(/^Broken\. /, "");
  const items = w.roots.filter((r) => r.fix).map((r) => `<li><p><b>${esc(name(r.name))}</b> · ${esc(said(r))}</p>`
    + `<label class="ow-yes"><input type="file" accept=".csv,.txt,text/csv,text/plain" data-upload hidden><span>${esc(r.fix.label)}</span></label></li>`);
  for (const r of w.roots.filter((x) => x.takeOver)) items.push(`<li><p><b>${esc(name(r.name))}</b> · ${esc(r.said)}</p><div class="wr-take">${takeOver(r)}</div></li>`);
  if (w.ordering?.on && !w.ordering.postal) items.push(`<li><p><b>Your postal address</b> · No email goes to a buyer until it is in.</p><label class="ow-save" for="op-postal">Add it</label></li>`);
  return items.length ? `<section class="wr-needs" aria-labelledby="wr-needs-h"><p class="ow-tag" id="wr-needs-h">NEEDS YOU · ${items.length}</p><ul>${items.join("")}</ul></section>` : "";
}

/** The Wiring: below ground, a plate at the end of each root, then the rules and the plan on the lifted sheet. */
export function wiringRoom(view, { width = 1120, phone = false, plan = undefined, alerts = null } = {}) {
  const w = view.wiring;
  const svg = drawWiring(w.roots, { width, height: phone ? 120 : 160, phone });
  const llm = w.roots.find((r) => r.key === "llm");
  const add = `<li class="wr-plate is-add" data-root="add"><label class="wr-add"><input type="file" accept=".csv,.txt,text/csv,text/plain" data-upload hidden><span>+ ${esc(w.add.label)}</span></label>`
    + `<p class="wr-said">Invoices, supplier bills or a bank statement, as a file.</p></li>`;
  return `<section class="ow-wiring" data-room-body="wiring"><h1 class="ow-greeting">Settings</h1>`
    + needsYou(w)
    + `<figure class="wr-ground">${svg}</figure>`
    + `<ol class="wr-plates">${w.roots.map(plate).join("")}${add}</ol>`
    + `<p class="ow-said" role="status" aria-live="polite" data-said></p>`
    + `<div class="wr-panels">`
    + `<section class="ow-panel wr-rules"><p class="ow-tag">YOUR RULES</p><form data-wiring-rules><ul class="ow-rules">${w.rules.map(ruleLine).join("")}</ul></form>`
    + `<p class="ow-note" role="status" aria-live="polite" data-rules-said>Each number is saved the moment you change it.</p></section>`
    + `<section class="ow-panel" data-plan>${plan === undefined ? `<p class="ow-tag">YOUR PLAN</p><p class="ow-note">Reading your plan.</p>` : planPanel(plan)}</section>`
    // hidden until the server says alerts are switched on (a VAPID key); then the device's own state is drawn
    + `<section class="ow-panel" data-alerts${alerts ? "" : " hidden"}>${alertsPanel(alerts ?? "reading")}${install()}</section>`
    + `<section class="ow-panel mcp-panel" data-mcp><p class="ow-tag">CHATGPT OR CLAUDE</p>`
    + `<p class="ow-note">${llm ? `${esc(llm.said)} ` : ""}Ask about your business from ChatGPT or Claude: which customers are slipping, a customer's orders, prices left behind, today's orders.</p>${connectButton()}</section>`
    + (w.ordering ? `<section class="ow-panel op-panel" data-ordering>${orderingPanel(w.ordering)}</section>` : "")
    + `</div></section>`;
}

/** One booking opened from its stone or its line: who, what, when, the buyer's note, and move or cancel. */
function bookingCard(s, view) {
  const by = s.by === "buyer" ? `Booked by the buyer, ${s.account}, from their ordering link.` : "Booked by you.";
  return `<div class="au-card" id="booking-${esc(s.id)}" data-booking-card="${esc(s.id)}" hidden>`
    + `<p class="ow-tag">${esc(s.type.toUpperCase())}</p><p class="au-card-who">${esc(s.account)}</p>`
    + `<p class="au-card-when">${esc(s.day)} at ${esc(s.when)}</p>`
    + (s.note ? `<p class="au-card-note">${s.by === "buyer" ? "Their note" : "Note"}: ${esc(s.note)}</p>` : "")
    + `<p class="ow-note">${esc(by)}</p>`
    + `<div class="au-card-do"><button type="button" class="ow-save" data-booking-move-open>Move</button>`
    + `<button type="button" class="ow-save" data-booking-cancel-open>Cancel</button></div>`
    + `<form class="au-move" data-booking-move hidden><label>Day <input type="date" name="date" value="${esc(s.date)}" min="${esc(view.audience.today)}" max="${esc(view.audience.add.until)}" required></label>`
    + `<label>Time <input type="time" name="time" value="${esc(s.time)}" required></label><button class="ow-action" type="submit">Move it</button></form>`
    + `<div class="au-sure" data-booking-cancel hidden><p>Cancel ${esc(s.type.toLowerCase())} for ${esc(s.account)}?</p>`
    + `<button type="button" class="ow-action" data-booking-cancel-yes>Cancel it</button><button type="button" class="ow-save" data-booking-cancel-keep>Keep it</button></div>`
    + `</div>`;
}

/** The Audience (section 10.6, task 7f-2): the path of bookings, the same by day beside it, and Add a booking. */
export function audienceRoom(view, { width = 1120, phone = false } = {}) {
  const a = view.audience;
  const pathW = phone ? width : Math.round(width * 0.64);
  const path = a.stones.length
    ? `<figure class="au-path">${drawPath(a.stones, { width: pathW, height: phone ? 340 : 440, phone })}</figure>`
    : `<p class="ow-line au-none">${esc(a.line)}</p>`;
  const more = a.stones.length > (phone ? 4 : 6) ? `<p class="ow-note">The path shows the next ${phone ? 4 : 6}; the list has them all.</p>` : "";
  const list = a.days.length
    ? a.days.map((d) => `<li class="au-day${d.today ? " is-today" : ""}"><p class="au-day-h">${esc(d.day)}</p><ul>`
      + d.items.map((s) => `<li><button type="button" class="au-line" data-booking-open="${esc(s.id)}" aria-controls="booking-${esc(s.id)}" aria-expanded="false">`
        + `<span class="au-line-when">${esc(s.when)}</span><span class="au-line-what">${esc(s.type)} · ${esc(s.account)}</span></button></li>`).join("")
      + `</ul></li>`).join("")
    : "";
  const accounts = `<datalist id="au-accounts">${a.accounts.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>`;
  const add = `<form class="au-add" data-booking-add hidden><p class="ow-tag">ADD A BOOKING</p>`
    + `<label>Account <input name="account" list="au-accounts" autocomplete="off" maxlength="80" required></label>${accounts}`
    + `<label>Type <select name="type">${a.types.map((t) => `<option>${esc(t)}</option>`).join("")}</select></label>`
    + `<label>Day <input type="date" name="date" value="${esc(a.today)}" min="${esc(a.today)}" max="${esc(a.add.until)}" required></label>`
    + `<label>Time <input type="time" name="time" value="09:00" required></label>`
    + `<label>Note <input name="note" maxlength="500" autocomplete="off"></label>`
    + `<button class="ow-action" type="submit">Book it</button></form>`;
  const choices = [...a.choices, ...a.types.filter((t) => !a.choices.includes(t))];
  const types = `<form class="au-types" data-booking-types><p class="ow-tag">WHAT BUYERS CAN BOOK</p><ul>`
    + choices.map((t) => `<li><label><input type="checkbox" name="type" value="${esc(t)}"${a.types.includes(t) ? " checked" : ""}> ${esc(t)}</label></li>`).join("")
    + `</ul><p class="ow-note" role="status" aria-live="polite" data-types-said>Saved the moment you change it.</p></form>`;
  return `<section class="ow-audience" data-room-body="audience"><h1 class="ow-greeting">Bookings</h1>`
    + `<div class="au-grid">${path}<aside class="au-side">`
    + (list ? `<p class="ow-tag">THE NEXT TWO WEEKS</p><ol class="au-list">${list}</ol>${more}` : "")
    + `<button type="button" class="ow-action" data-booking-add-open aria-expanded="false">${esc(a.add.label)}</button>${add}`
    + `<p class="ow-said" role="status" aria-live="polite" data-booking-said></p>`
    + `<div class="au-cards">${a.stones.map((s) => bookingCard(s, view)).join("")}</div>${types}</aside></div></section>`;
}

/**
 * Ask Hubris (section 10.3, task 7g): a bar fixed to the bottom of every room, one field and a
 * microphone (shown only where the browser can listen), and the answer in a panel above it with the
 * file and lines behind every figure.
 */
export function askBar() {
  return `<div class="ask"><section class="ask-panel" data-ask-panel hidden aria-live="polite"></section>`
    + `<div class="ask-row"><form class="ask-bar" data-ask-form role="search"><label class="ask-label" for="ask-q">Ask Hubris</label>`
    + `<input id="ask-q" name="q" type="text" maxlength="300" autocomplete="off" placeholder="Ask Hubris about your business">`
    + `<button type="button" class="ask-mic" data-ask-mic hidden aria-label="Ask out loud">${MIC}</button>`
    + `<button type="submit" class="ask-go" aria-label="Ask">→</button></form>${connectButton("ask")}</div></div>${mcpDialog()}`;
}

/**
 * Connect your LLM (section 15, task 13b): the button in The Wiring and beside the Ask Hubris bar, and the panel
 * it opens: make the key, then the address with a copy button, a one-line setup per app and the setup file.
 */
export function connectButton(where = "wiring") {
  return `<button type="button" class="mcp-open${where === "ask" ? " is-ask" : ""}" data-mcp-open aria-haspopup="dialog">`
    + `<span class="mcp-open-label">${esc(MCP_LABEL)}</span><span class="mcp-open-under">${esc(MCP_UNDER)}</span></button>`;
}
export function mcpDialog() {
  return `<dialog class="mcp-dialog" data-mcp-dialog aria-labelledby="mcp-title"><div class="ask-head"><p class="ow-tag" id="mcp-title">${esc(MCP_LABEL.toUpperCase())}</p>`
    + `<button type="button" class="ask-close" data-mcp-close aria-label="Close">×</button></div>`
    + `<p class="mcp-lead">ChatGPT or Claude can read your business here, at one address, with your key. It only reads: it never sends, charges or changes anything.</p>`
    + `<div class="mcp-make" data-mcp-make-row><button type="button" class="ow-action" data-mcp-make>Make my key</button>`
    + `<p class="ow-note">A new key turns off any key made before.</p></div>`
    + `<div class="mcp-made" data-mcp-made hidden></div>`
    + `<p class="ow-said" role="status" aria-live="polite" data-mcp-said></p>`
    + `<button type="button" class="mcp-off" data-mcp-off>Turn the key off</button></dialog>`;
}
/** What the panel shows once the key is made: shown once, kept only in the page. */
export function mcpMade(mcp) {
  const copy = (text, label) => `<button type="button" class="ow-save" data-mcp-copy="${esc(text)}">${esc(label)}</button>`;
  return `<p class="ow-tag">THE ADDRESS</p><div class="mcp-line"><code class="mcp-code">${esc(mcp.link)}</code>${copy(mcp.link, "Copy")}</div>`
    + `<p class="ow-tag">ONE LINE TO SET IT UP</p><ul class="mcp-lines">`
    + mcp.lines.map((l) => `<li><p class="mcp-app">${esc(l.app)}</p><div class="mcp-line"><code class="mcp-code">${esc(l.line)}</code>${copy(l.line, "Copy")}</div></li>`).join("")
    + `</ul><p class="ow-tag">OR GIVE IT THE SETUP FILE</p>`
    + `<p class="ow-note">The goal, the steps and the checkpoints, so it sets itself up.</p>`
    + `<button type="button" class="ow-action" data-mcp-download>Download the setup file</button>`
    + `<p class="ow-note mcp-keep">${esc(mcp.keep)}</p>`;
}
const MIC = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>`;

/** An answer: Hubris's sentences, then where each figure came from, in the monospace. */
export function askAnswer(ask) {
  const sources = (ask.sources ?? []).filter((s) => s.lines)
    .map((s) => `<li>${esc(s.file)} · ${esc(s.lines)}</li>`).join("");
  return `<div class="ask-head"><p class="ow-tag">YOU ASKED</p><button type="button" class="ask-close" data-ask-close aria-label="Close">×</button></div>`
    + `<p class="ask-q">${esc(ask.question)}</p>`
    + `<div class="ask-a">${(ask.said ?? []).map((s) => `<p>${esc(s)}</p>`).join("")}</div>`
    + (sources ? `<p class="ow-tag">FROM YOUR FILES</p><ul class="ask-src">${sources}</ul>` : "");
}

export function ownerPage(view, { room = "home", width, height, phone = false, plan = undefined, alerts = null } = {}) {
  if (view.state === "setup") {
    return `<div class="ow is-setup${phone ? " is-phone" : ""}" data-room="setup">${topBar(view)}`
      + `<main class="ow-main">${setupScreen(view)}</main></div>`;
  }
  // an account's page is the tree zoomed in, so the rail keeps Home marked while it is open
  if (room === "account" && "account" in view) {
    return `<div class="ow${phone ? " is-phone" : ""}" data-room="account">${rail(view, "home")}${topBar(view)}`
      + `<main class="ow-main">${accountPage(view, { width, phone })}</main>${askBar()}</div>`;
  }
  const here = view.rooms.some((r) => r.key === room) && (room === "home" || view[room]) ? room : "home";
  const body = here === "calls" ? callsRoom(view) : here === "verdict" ? verdictRoom(view, { width, phone })
    : here === "wiring" ? wiringRoom(view, { width, phone, plan, alerts }) : here === "audience" ? audienceRoom(view, { width, phone })
    : home(view, { width, height, phone });
  return `<div class="ow${phone ? " is-phone" : ""}" data-room="${here}">${rail(view, here)}${topBar(view)}`
    + `<main class="ow-main">${body}</main>${askBar()}</div>`;
}
