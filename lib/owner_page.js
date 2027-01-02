/**
 * The owner app's markup (docs/history/SPEC.md section 10, task 7a): the frame every room shares and the
 * rooms, as pure functions of lib/owner.js's view. The browser (assets/owner-app.js) and the still
 * frames (scripts/owner-still.mjs) draw the same thing from the same view.
 *
 *   ownerPage(view, { room, width, height, phone }) -> the app's markup
 *
 * Today, Poneglyph and Hubris (Hagen, 2027-01-01), along the top bar (docs/build/FDE.md, "What the signed-in screen shows"): Today (what needs the owner,
 * their own lists due today, what is running low, then the tree at the foot), Poneglyph (the map, lib/owner_business.js) and Hubris (the gaps they
 * named, the lists they keep with the day each was kept and whose words it came from, the lists ready for them to keep,
 * and one line offering their own AI). Settings (their AI, their files, their plan) sits behind the person's initial, in the company menu. The bar lists only
 * those (lib/owner.js ROOMS and MENU), so nothing leads nowhere. There is no Ask bar; nothing in the app needs an AI
 * (Hagen, 2026-12-13: "Works without AI; the owner's AI amplifies").
 * Until the owner opens Today the app is the one setup screen (section 10.1; since 2026-12-21 the four steps of
 * lib/onboarding.js), with no tabs, since no room is open yet.
 */
import { pieceAt } from "./built_page.js";
import { drawBranch, drawTapestry, levelAt, treeList } from "./tree.js";
import { LABEL as MCP_LABEL, UNDER as MCP_UNDER } from "./owner_mcp_words.js";
import { hubrisState } from "./hubris_state.js";
import { THINGS, fold } from "./ontology.js";
import { drawn } from "./ai_gate.js";
import { needsCard } from "./owner_needs_card.js";
import { namesLine } from "./line_names.js";
import { customersTable } from "./customers_table.js";
import { sinceCard } from "./since_card.js";
import { mapStage, missingCard, named, needSaid, opens } from "./onboarding_page.js";
import { TAKES as FILES, outPanel, sendButton } from "./pile_page.js";
import { GIVEN, ROLES } from "./access.js";
import { askScreen } from "./build_stage.js";
import { madeScreen } from "./built/page.js";
import { wholeDrawing } from "./build_page.js";
import { builtTable } from "./built_table.js";
import { staffFolders } from "./staff_page.js";
import { glyph, listTile, systemLine, tile } from "./icons.js";
import { introStrip } from "./intro_page.js";
import { freshState, nothingForThem, settle, todayScreen } from "./today_screen.js";
import { booksSlot, otherWays } from "./owner_live_page.js";
import { todayCard } from "./work_page.js";
import { rulesBuilt, rulesToday } from "./rule_card.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Four roads (BRAND.md): the mark, in its own cell at the head of the top bar. */
export const MARK = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M5 5L5 37.43L28.05 27.97A9 9 0 0 1 30.99 20.3L23.6 5ZM59 5L29.16 5L35.49 18.13A9 9 0 0 1 44.1 21.47L59 15.51ZM59 59L59 20.89L45.96 26.11A9 9 0 0 1 41.48 34.81L47.37 59ZM5 59L42.22 59L36.62 35.99A9 9 0 0 1 29.95 32.59L5 42.83Z" fill="currentColor"/></svg>`;

/** The first letter of a name, for the person's initial in the top bar. */
const initialOf = (name) => (String(name ?? "").trim().match(/\p{L}|\p{N}/u)?.[0] ?? "").toUpperCase();

/**
 * The top bar every room shares (docs/build/FDE.md, "What the signed-in screen shows", 2026-12-18): on the left
 * Hubris's mark in its ring, the company's own Hubris by name
 * ("Henderson Supply · Hubris") and its state in words (lib/hubris_state.js); then the three tabs (lib/owner.js
 * ROOMS, along the bottom on a phone); on the right the person's name and initial, which open the company menu
 * (Settings, and signing out). In setup, before the tree is open, only the mark and the name: no tab leads anywhere
 * yet, but from the moment the map first shows the owner can search it and connect their LLM there (llmButton). The ring keeps the pulse's class, so it breathes at rest (lib/motion.js).
 */
export function topBar(view, room = null, { sitting = false } = {}) {
  const st = hubrisState(view);
  const mark = `<span class="ow-pulse ow-ring is-${st.key}" role="img" aria-label="${esc(`Hubris: ${st.words}`)}">${MARK}</span>`;
  const hub = `<div class="ow-hub">${mark}<div class="ow-hub-w"><p class="ow-business">${esc(view.business)}<span class="ow-hub-n"> · Hubris</span></p>`
    + `<p class="ow-state" data-state-said>${esc(st.words)}</p></div></div>`;
  const llm = sitting ? "" : llmButton(view);
  if (view.state === "setup" || !room) return `<header class="ow-top">${hub}${!sitting && view.path?.stage === "map" ? FIND : ""}${llm}</header>`;
  // files go in from every screen, by whoever may send them
  // with no file in yet the page itself is the one place to send the first
  const add = sitting || view.seat?.map || view.state === "empty" ? "" : `<label class="ws-btn ow-add" title="Add files"><input type="file" accept="${FILES}" data-upload multiple hidden>${glyph("upload")}<span>Add files</span></label>`;
  return `<header class="ow-top">${hub}${tabs(view, room)}${view.rooms.some((r) => r.key === "business") ? FIND : ""}<div class="ow-top-r">${add}${llm}${companyMenu(view, room)}</div></header>`;
}
/** Poneglyph's three ways to look at the business (lib/ontology_page.js), beside the places while it is open. The screen says which it is (data-place). */
const PLACES = [["files", "Files", "#business?files=1"], ["map", "Map", "#business"], ["list", "List", "#business?list=1"]];
function places(view, room) {
  const map = room === "business" && view.state !== "setup" && !view.businessMap?.tool ? view.businessMap?.html : null, at = map?.match(/ data-place="(files|map|list)"/)?.[1];
  return map ? `<nav class="ow-places" aria-label="Poneglyph">${PLACES.map(([k, name, href]) => `<a href="${href}"${k === at ? ' aria-current="page"' : ""}>${name}</a>`).join("")}</nav>` : "";
}
/**
 * The owner's own LLM, at the right end of the bar on every screen from the first map on (view.ai is on the owner's view alone): a quiet
 * outline button until one is connected, then plain words with a small mark, hollow once it has been silent for two weeks. Both open the one panel.
 */
export function llmButton(view) {
  const ai = view.ai;
  if (!ai || (view.state === "setup" && view.path?.stage !== "map")) return "";
  return ai.used ? `<button type="button" class="ow-llm is-on${ai.quiet ? " is-quiet" : ""}" data-llm data-mcp-open aria-haspopup="dialog" title="${esc(ai.said)}"><i aria-hidden="true"></i>Your LLM<span class="sr-only">${ai.quiet ? ", silent lately" : ", connected"}</span></button>`
    : `<button type="button" class="ws-btn ow-llm" data-llm data-mcp-open aria-haspopup="dialog">${MCP_LABEL}</button>`;
}

/** Search across the whole business, on every screen ("/" goes to it). On a phone it is a button that opens it over the bar. */
const FIND = `<button type="button" class="ow-find-o" data-search-open aria-label="Search your business">${glyph("search")}</button>`
  + `<form class="ow-find" role="search" data-business-search data-search-box>${glyph("search")}<input type="search" name="q" placeholder="Ask a question, or search" aria-label="Search your business" aria-keyshortcuts="/" autocomplete="off"><button type="submit" class="ow-find-go">Search</button></form>`;

/** The tabs. An account's page is Today's tree zoomed in, so Today stays marked while one is open; a built list opened keeps Built marked. */
export function tabs(view, room) {
  const here = room === "account" ? "home" : room === "business" && view.businessMap?.tool && view.rooms.some((r) => r.key === "built") ? "built" : room;
  return `<nav class="ow-tabs" aria-label="Rooms">${view.rooms.map((r) => `<a class="ow-tab${r.key === here ? " is-here" : ""}" href="#${r.key}" data-room="${r.key}"`
    + `${r.key === here ? ' aria-current="page"' : ""}>${esc(r.name)}</a>`).join("")}</nav>${places(view, room)}`;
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
export { TAKES as FILES } from "./pile_page.js";

/** A customer's one page, on the map (lib/thing_top.js). An old #account= link opens it too (assets/owner-app.js settle). */
const customerHref = (name) => `#business?${new URLSearchParams({ thing: "customer", key: name })}`;

/** The one action each state gets: a room, an account, or a file to send. */
function action(a) {
  if (!a) return "";
  if (a.kind === "room") return `<a class="ow-action" href="#${esc(a.room)}">${esc(a.label)}</a>`;
  if (a.kind === "account") return `<a class="ow-action" href="${esc(customerHref(a.account))}">${esc(a.label)}</a>`;
  return `<label class="ow-action"><input type="file" accept="${FILES}" data-upload multiple hidden><span>${esc(a.label)}</span></label>`;
}

/**
 * Today (docs/build/HANDS.md, lib/today_screen.js): the place the owner works. The rows and the one open are its own; the
 * week's other work is a folder each, its middle drawn by the card it always had. One slim line across the top is either
 * what is wrong with their files or the next thing to try. No total stands on it: an owner has their books for that
 * (BRAND.md v17). Their customers and the tree are on Your business (customersAt).
 */
export function home(view, { desk = freshState(), phone = false } = {}) {
  if (view.opens) settle(view, desk, { phone });
  return todayScreen(view, desk, { ...todayFolders(view), files: todayFiles(view), act: todayAct(view), line: slimLine(view), phone });
}
/** Files that wait on an answer (lib/waiting.js): what waits, and the way to answer. First on Today, in setup and in Settings. */
const waitLine = (w) => (w?.line ? `<aside class="td-line1 ow-hold" data-waits><span><b>${esc(w.line)}</b> ${esc(w.help)}</span><label class="ow-yes"><input type="file" accept="${FILES}" data-upload multiple hidden><span>${esc(w.press)}</span></label>${w.files.length ? `<button type="button" class="ow-later" data-wait-out="${esc(w.files.map((f) => f.id).join(" "))}">${w.out ?? (w.files.length === 1 ? "Leave it out" : "Leave them out")}</button>` : ""}</aside>` : "");
/** What their LLM just wrote and nobody has turned on: the moment they wait for after Build it, so it stands first, with its one way in. */
export const readyCard = (view) => (view.seat?.map ? [] : view.pieces ?? []).filter((p) => !p.on).slice(0, 3).map((p) => `<aside class="td-line1 ow-hold" data-ready="${esc(p.id)}"><span><b>${esc(p.name)} is ready to try.</b> Your LLM wrote it. Nothing turns on until you say yes.</span><a class="ow-yes" href="${esc(pieceAt(p.id))}">Open it</a></aside>`).join("");
/** Everywhere else a figure stands: the day the invoices reach. */
const waitReach = (view) => (view.waiting?.reach ? `<p class="ow-reach">${esc(view.waiting.reach)}${view.waiting.line ? ` <a href="#home">Answer it</a>` : ""}</p>` : "");
export const todayFiles = (view) => (view.seat?.map ? "" : `<label class="ws-btn td-file"><input type="file" accept="${FILES}" data-upload multiple hidden><span>${view.state === "empty" ? "Send your files" : "Send files"}</span></label>`);
/** Where the sentence of a morning with nothing open leads: the lists that are ready, in Hubris. */
export const todayAct = (view) => (view.seat?.map ? '<a class="ws-btn" href="#business">Open the business</a>' : view.action?.kind === "room" ? action(view.action) : "");
/** What the folders under "This week" are called and hold, each only where there is something in it; yes: what waits for a yes, last on Today itself. */
export function todayFolders(view) {
  if (view.seat?.map) return staffFolders(view);
  const mine = view.work?.mine?.total || null;
  const cards = { "card:work": todayCard(view.work) + rulesToday(view.rules), "card:pages": view.pages?.today ?? "", "card:since": sinceCard(view.since), "card:month": reportCard(view.report) };
  const names = { "card:work": ["Who has what", mine], "card:pages": ["Your pages", null], "card:since": ["New in your files", null], "card:month": ["Reports", null] };
  return { cards, names, yes: needsCard(view.needs) };
}
function slimLine(view) {
  // a file that waits on an answer stands first, and where the introduction would: what is on the screen may not hold it yet
  return readyCard(view) + (view.yours?.from ? "" : outPanel(view.files_out ?? [])) + (view.waiting?.line ? waitLine(view.waiting) : "") + namesLine(view.names ?? 0) + (view.waiting?.line ? "" : introLine(view));
}
function introLine(view) {
  if (!["live", "quiet", "empty"].includes(view.state)) return `<p class="td-line1" data-live>${esc(view.line)}</p>${action(view.action)}`;
  const i = view.intro, at = i?.on ? i.jobs.find((j) => j.key === i.now) : null;
  if (!i?.on) return "";
  return `<aside class="td-line1" data-intro aria-label="Getting used to it"><span>${at ? `Next to try, ${i.done + 1} of ${i.total}: <b>${esc(at.title)}</b>` : "<b>That's how it works.</b>"}</span>${at ? `<a class="ws-btn" href="${esc(at.href)}" data-intro-go="${esc(at.key)}">${esc(at.go)}</a>` : ""}<button type="button" class="ow-later" data-intro-hide>Put this away</button></aside>`;
}
/** Every customer and the tree they grow on, at the foot of Your business. */
export function customersAt(view, { width = 1120, height = 780, phone = false } = {}) {
  if (!view.tree?.accounts?.length) return "";
  const svg = drawTapestry(view.tree, { level: levelAt(1, { phone }), width, height, phone });
  return `<div class="ow-home td-customers">${customersTable(view.tree)}${camera()}<figure class="ow-tree" data-drop data-tree data-w="${width}" data-h="${height}"${phone ? " data-phone" : ""}>${svg}${treeList(view.tree)}</figure></div>`;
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
      + `<p class="ow-note">Send your last stock count, one line an item with how many you have and the day you counted, and I'll say what's low and ${s.bare ? "who it comes from" : "write the order to each supplier"}.</p>`
      + (list ? `<p class="ow-tag">Selling most, from your invoices</p><ul class="ow-stock-l">${list}</ul>` : "")
      + `<div>${fileButton("Send a stock count")}</div>` + end;
  }
  if (s.state === "fine") return head("Your stock", "Everything you counted lasts until a new order would arrive.") + `<p class="ow-note">${esc(s.from)}</p>` + end;
  if (s.state === "old") {
    return head("Your stock", esc(s.said)) + (s.items.length ? `<p class="ow-note">Low on ${esc(s.since)}, and others may be by now:</p><ul class="ow-stock-l">${s.items.map((i) => `<li><b>${esc(i.what)}</b></li>`).join("")}${s.more ? `<li>And ${s.more} more</li>` : ""}</ul>` : "")
      + `<p class="ow-note">Send your sales since ${esc(s.since)}, and Hubris works out ${s.bare ? "what is low now" : "how many to order"}.</p><div>${fileButton("Send newer sales")}</div>` + end;
  }
  const [first] = s.items;
  const others = s.items.slice(1).map((i) => `<li><b>${esc(i.what)}</b>: about ${i.days} days left, out around ${esc(i.out)}.</li>`).join("");
  const orders = s.orders.map((o) => `<div class="ow-draft-card"><p class="ow-tag">Your order to ${esc(o.supplier)}</p>`
    + `<ul class="ow-stock-l">${o.lines.map((l) => `<li><b>${l.qty.toLocaleString("en-US")}</b> × ${esc(l.what)}${l.check ? `<br>Check the number. ${esc(l.check)}` : ""}</li>`).join("")}</ul>`
    + `<p class="ow-note">Arrives around ${esc(o.arrives)} if it goes today. Up to what lasts until the next one, in whole cases and their minimum.</p>`
    + `<button class="ow-save" type="button" data-stock-copy="${esc(o.text)}">Copy the order</button></div>`).join("");
  return head(`Running low${s.items.length + s.more > 1 ? ` · ${s.items.length + s.more} items` : ""}`, `${esc(first.what)} will be out around ${esc(first.out)}.`)
    + `<p class="ow-note">About ${first.days} days left. ${first.short ? `An order to ${esc(first.supplier)} today arrives around ${esc(first.arrives)}, ${first.late} day${first.late === 1 ? "" : "s"} after you're out, so the sooner it goes the shorter the gap.` : `An order to ${esc(first.supplier)} today arrives around ${esc(first.arrives)}, in time.`}</p>`
    + (others ? `<ul class="ow-stock-l">${others}</ul>` : "")
    + orders + `<p class="ow-note ow-stock-from">${esc(s.from)}${orders ? " Copy an order into an email to the supplier, or read it down the phone." : ""}</p>` + end;
}

/**
 * Today's card of the owner's own (docs/build/OWN.md, lib/own.js): what they asked Hubris to keep an eye on, through
 * their own assistant, in their words; each due today with what it shows from their files, the rest named with their day.
 * Every one of them, due or not, is in Hubris, where it can be taken out.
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
        : w.total ? `${w.worked ? `<p class="by-ai-w" data-worked>${esc(w.worked)}</p>` : ""}<ul class="ow-stock-l">${rows}</ul>${w.total > 3 ? `<p class="ow-note">And ${w.total - 3} more.</p>` : ""}`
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
    + `<p class="ow-note ow-stock-from">${esc(o.from)} Every one is in <a href="#built">Hubris</a>, where you can turn more on or take one out.</p></div></section>`;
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

/** Where the one export that adds most is found, behind a press: nothing waits on it. */
const salesExport = () => `<details class="lv-others"><summary>Where your sales export is</summary>${whereTo()}</details>`;

/** ways: { quickbooks, others }, what a new client can connect in place of a file (lib/owner_live.js), or null while nothing can be. */
function panelBody(p, { why = true, edit = false, ways = null } = {}) {
  if (p.done && !edit) return `<p class="ow-done">${TICK}<span>${esc(p.said)}</span></p>`;
  const lead = p.key === "sales" ? "" : `<p class="ow-ask">${esc(p.ask)}</p>${why && p.why ? `<p class="ow-note">${esc(p.why)}</p>` : ""}${p.skipped ? `<p class="ow-note">Left for later.</p>` : ""}`;
  if (p.key === "sales") {
    // the one thing setup needs. Where QuickBooks can be connected it is the page's one filled button, and the file box is right
    // under it as the other way in; where it can't, the file is. The whole card takes a dropped file either way
    const books = Boolean(ways?.quickbooks);
    return (books ? `<ul class="st-rows lv-first">${booksSlot({ first: true })}</ul><p class="lv-or">Or drop in everything you have</p>` : lead)
      + `<div class="ow-drop">${DOC}${fileButton(books ? "Choose your files" : "Drop in everything you have", { main: !books })}<span class="ow-note">${esc(p.note)}</span>`
      + `<span class="ow-note ow-opens">${sendButton("Choose a whole folder", { cls: "ow-folder", folder: true })}${p.opens ? ` · ${esc(p.opens)}` : ""}</span></div>${otherWays()}`
      + salesExport()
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
  + `<p>Then turn on alerts in Settings, so what is new reaches you the morning it shows.</p></details>`;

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
function stepOf(p, { opens = null, row = false, ways = null } = {}) {
  const head = p.key === "sales" ? "" : `<span class="ow-panel-h">${row ? `<b class="ow-panel-n">${esc(p.name)}</b>` : `<span class="ow-tag">${esc(p.tag)}</span>`}${need(p)}</span>`;
  const main = p.key === "sales";
  const cls = `ow-panel${main && !p.done ? " is-here" : ""}${p.done ? " is-done" : ""}${p.skipped ? " is-skipped" : ""}${row ? " is-row" : ""}`;
  const attrs = `class="${cls}" data-panel="${p.key}"${p.key === "bank" || main ? " data-drop" : ""}`;
  if (main) return `<li ${attrs}>${ways?.quickbooks ? "" : head}${panelBody({ ...p, opens }, { ways })}</li>`;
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

/** Beside the first step: what the file turns into, counted, on the invented sample. */
function samplePayoff(b) {
  return `<section class="ow-payoff is-sample"><p class="ow-tag">From ${n$(b.lines)} invoice lines</p><div class="ow-payoff-b"><div class="ow-payoff-l"><ul class="ow-built">`
    + builtRow(b.customers, b.customers === 1 ? "customer, with what they buy" : "customers, each with what they buy", "customer")
    + builtRow(b.items, b.items === 1 ? "item they buy from you" : "items they buy from you", "item")
    + `<li>${tile("map")}<b></b><span>One map of your business: your customers, items and suppliers, and what joins them.</span></li>`
    + `<li>${tile("list")}<b></b><span>What you still keep by hand on a spreadsheet, each with a button to build software for it.</span></li></ul></div></div></section>`;
}

/** What Hubris has, a line each: the sales, the bank and bills, and the way to add or change either. */
function hasRows(su) {
  const [sales, bank] = su.panels;
  return `<p class="ow-tag">What Hubris has</p><ol class="ow-panels is-rows ow-has">${sales.done ? salesRow(sales, su.sent?.invoices) : noSalesRow(sales)}${bank.done ? stepOf(bank, { row: true }) : todoRow(bank)}${su.billsSaid ? billsRow(su) : ""}</ol>`;
}

/** The last file of a kind, and the way to take a wrong one back out. */
const sentFile = (x) => (x ? `<p class="ow-note" data-sent>The last one: ${esc(x.name)}, ${n$(x.lines)} ${x.lines === 1 ? "line" : "lines"}.${x.fixed ? "" : ` <button class="yr-gap-x" type="button" data-file-out="${esc(x.kind)}" data-name="${esc(x.name)}">Take it out</button>`}</p>` : "");

/** The sales, in: a finished line, and Change takes a newer export, which joins it (lib/file_history.js). */
const salesRow = (p, sent) => `<li class="ow-panel is-row is-done" data-drop><details class="ow-fold"><summary><span class="ow-panel-h"><span class="ow-done">${TICK}<b class="ow-panel-n">${esc(p.name)}</b><span>${esc(p.said)}</span></span><span class="ow-fold-go">Change</span></span></summary>`
  + `<div class="ow-fold-b"><div class="ow-row">${fileButton("Choose a newer invoice export")}<span class="ow-note">It joins the lines already here. Nothing is counted twice.</span></div>${sentFile(sent)}</div></details></li>`;

/** On the map with no sales on it: what they would add, and where the export is. */
const noSalesRow = (p) => `<li class="ow-panel is-row is-todo" data-panel="sales" data-drop><details class="ow-fold"><summary><span class="ow-panel-h"><span class="ow-done"><i class="ow-ring" aria-hidden="true"></i><b class="ow-panel-n">${esc(p.name)}</b><span>Not in yet</span></span><span class="ow-fold-go">Add them</span></span></summary>`
  + `<div class="ow-fold-b"><p class="ow-note">${esc(p.help)}</p><div class="ow-row">${fileButton("Choose your sales export")}</div>${whereTo()}</div></details></li>`;

/** What each optional step adds, in a few words, under its name; in the card beside done rows, only "Optional", on their line. */
const OPTIONAL = { bank: "puts your suppliers and what things cost you on your map" };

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

/** Beside the first step: the card the file turns into, on the invented sample, said so first. */
const setupSide = (su) => `<aside class="ow-setup-side"><p class="ow-tag">What you&#39;ll see once your files are in</p>`
  + `<p class="ow-src">An invented example: ${esc(su.sample.business)}&#39;s files.</p>${samplePayoff(su.sample)}</aside>`;

/**
 * Setup (docs/build/FDE.md, "The first hour"): the first step, QuickBooks or one file, and then the map of their business with
 * what is missing under it (lib/onboarding.js). What they have sent, and every way to send more, is at the foot of the map.
 */
export function setupScreen(view, { sitting = false } = {}) {
  const su = view.setup, path = view.path;
  const on = (view.pieces ?? []).filter((p) => p.on), made = readyCard(view) + (on.length ? `<p class="ow-note">Your own software: ${on.slice(0, 6).map((p) => `<a href="${esc(pieceAt(p.id))}">${esc(p.name)}</a>`).join(", ")}${on.length > 6 ? `, <a href="#built">and ${on.length - 6} more</a>` : ""}.</p>` : "");
  if (path.stage === "map") {
    const files = `<section class="om-files">${hasRows(su)}<ul class="st-rows" data-ways>${booksSlot()}</ul>${otherWays()}${HELP}</section>`;
    return `<section class="ow-setup is-open" data-state="setup" data-drop>${waitLine(view.waiting)}${made}${LIVE}${mapStage(path, { sitting, seat: view.seat ?? null, answers: view.answers ?? [], files })}</section>`;
  }
  const [sales, ...rest] = su.panels, allDone = rest.every((p) => p.done);
  return `<section class="ow-setup" data-state="setup" data-drop><header class="ow-setup-h"><p class="ow-hello">${esc(su.welcome)}</p><h1 class="ow-welcome">${esc(su.headline)}</h1>`
    + `<p class="ow-lead">${esc(view.ways?.quickbooks ? "Connect QuickBooks, or drop in everything you have. The map of your business comes up next." : su.lead)}</p></header>${outPanel(view.files_out ?? [])}${made}${waitLine(view.waiting)}`
    + `<div class="ow-setup-grid"><div class="ow-setup-steps">`
    // the first step, then the optional one, a row
    + `<ol class="ow-panels">${stepOf(sales, { opens: su.openNote, ways: view.ways })}</ol>${LIVE}`
    + `<p class="ow-tag ow-opt-h">${allDone ? "Also added" : "Later, if you like"}</p>`
    + `<ol class="ow-panels is-rows ow-has${allDone ? " is-all" : ""}">${rest.map((p) => (p.done ? stepOf(p, { row: true }) : todoRow(p))).join("")}${su.billsSaid ? billsRow(su) : ""}</ol>`
    + `</div>${su.sample ? setupSide(su) : ""}</div></section>`;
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
/** Argo's part of Built: whether every list they have on still works out after a change to the parts under it, as each says itself. */
function argoLine(lists, last = null) {
  const held = lists.filter((w) => w.held), back = lists.filter((w) => w.recalled && !w.held), many = (l) => `${l.length} ${l.length === 1 ? "list" : "lists"}`, one = lists.length === 1;
  const said = [held.length ? `${many(held)} held: ${held.map((w) => w.name).join(", ")}.` : "", back.length ? `${many(back)} showing the version before the last change: ${back.map((w) => w.name).join(", ")}.` : ""].filter(Boolean).join(" ");
  return `<section class="sy-part">${systemLine("argo")}<p class="ow-note">${esc(said || (one ? "Your list is on its latest version, and nothing is held." : `All ${lists.length} of your lists are on their latest version, and nothing is held.`))}${last ? ` Last change: <a href="#business?${esc(new URLSearchParams({ build: last.name }))}">${esc(last.said ?? last.name)}</a>, ${esc(last.what)} ${last.ai ? "by your AI with your yes" : last.by === "You" ? "by you" : `by ${esc(last.by)}`} on ${esc(last.day)}.` : ""}</p></section>`;
}

/**
 * Built (docs/build/BUILD.md): the box where the owner says what is missing, then everything they have in one drawing
 * (lib/build_page.js wholeDrawing), then one table of their software, a row each (lib/built_table.js). A row opens its own
 * screen, #business?build=<name>, where it is turned on, changed, copied, put in a group, put back or taken out. Under them the
 * map, the way to build one by hand, the reports, the rules and the pages.
 * Hubris makes no move of its own (Hagen, 2026-12-19: "Only what owners name or keep"), so this is all it has done for
 * them. Nothing here needs an AI.
 */
const pieces = (n) => `${n} ${n === 1 ? "piece" : "pieces"}`;
export function builtRoom(view) {
  const y = view.yours ?? { lists: [], ai: { on: false, said: "Not connected yet." }, from: null };
  const lists = y.lists ?? [];
  // the box opens once the owner's invoices are in: there is nothing to build a gap from before
  const open = Boolean(y.from), at = (p) => `#business?${new URLSearchParams(p)}`, builder = view.made != null, answered = new Set((view.answers ?? []).map((a) => a.gap)), theirs = y.gaps?.list ?? [], listed = new Set(theirs.filter((g) => g.state === "built").map((g) => g.id)), left = (l) => l.filter((g) => !answered.has(g.asked ?? g.id) && !listed.has(g.id));
  // somebody who doesn't see prices is shown no gap of the files, and still sees what they asked for themselves
  const m = view.missing ?? (left(theirs).length ? { gaps: [], said: theirs.toReversed() } : null);
  // what is missing comes first, each with Build it, with the box for their own words beside it; one that is built is in the table under it
  const missing = m && open ? missingCard({ gaps: left(m.gaps), said: left(m.said) }, { seat: view.seat ?? null, box: false }) : "";
  const parts = lists.length && open ? `<div class="sy-parts">${argoLine(lists, y.last)}</div>` : "";
  // the ways in and the map every list stands on, under them, with the rules and the pages
  // a weekly report somebody set up is still theirs to open; none is offered (COMPANY.md, "Not the offer")
  const r = view.report, report = r && !r.can ? `<a class="ws-card ob-open" href="#business?report=1">${tile("calendar")}<span class="ws-label">Weekly report</span><span class="ob-open-t">${esc(r.lists.join(", "))}. Ready every ${esc(r.name)} morning.</span><span class="ob-open-go" aria-hidden="true">→</span></a>` : "";
  const map = y.from ? `<div class="bt-opens"><a class="ws-card ob-open" href="#business">${tile("map")}<span class="ws-label">Poneglyph, your map</span><span class="ob-open-t">Every customer, order, item and supplier in your files, how each connects, and the file lines each comes from.</span><span class="ob-open-go" aria-hidden="true">→</span></a>${report}</div>` : "";
  const way = (href, icon, label, says) => `<a class="ws-card ob-open" href="${href}">${tile(icon)}<span class="ws-label">${label}</span><span class="ob-open-t">${says}</span><span class="ob-open-go" aria-hidden="true">→</span></a>`;
  const gone = (view.made ?? 0) - (view.pieces?.length ?? 0), own = builder ? `<div class="bt-opens">${way("#business?piece=new", "list", "Start from a spreadsheet", "Put in one you keep now, and your LLM builds software that fits it.")}${gone > 0 ? way("#business?piece=all", "edit", "Taken out", `${pieces(gone)} of your software you took out, with everything that was in ${gone === 1 ? "it" : "them"}.`) : ""}</div>` : "";
  const two = y.from || view.pages?.built ? `<div class="bt-two">${y.from ? rulesBuilt(view.rules) : ""}${view.pages?.built ?? ""}</div>` : "";
  // with no invoices in, what they built still stands here, and says that it has none to work on
  const table = builtTable({ ...y, bare: !open, drafts: view.needs?.lists ?? [], apps: view.software ?? null, mine: Boolean(view.ai), answers: view.answers, pieces: view.pieces, reminders: view.reminders });
  const rest = `${missing}${open ? "" : table ? `<p class="ow-line">No invoices are in now, so your software has none to work on. It is all kept, with what was typed into it.</p>${outPanel(view.files_out ?? [])}` : `<p class="ow-line">Your software shows here once your invoices are in.</p>`}${table}${own}${map}${two}${parts}`;
  return askScreen({ open, main: !/data-gap-build/.test(missing), tries: y.tries ?? [], middle: `<div class="hb-shelf">${rest}</div>`,
    map: y.whole ? `<div class="hb-map">${wholeDrawing(y.whole, { href: at })}</div>` : "" });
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
  const ai = view.ai ?? view.yours?.ai ?? { on: false, said: "Not connected yet." };
  const files = w.roots.filter((r) => FILE_ROOTS.includes(r.key));
  return `<section class="ow-wiring" data-room-body="wiring"><h1 class="ow-greeting">Settings</h1>`
    + waitLine(view.waiting) + fileFixes(files)
    // every way in on one screen: a file, always, and above it what the server says can be connected (lib/owner_live_page.js)
    + `<h2 class="st-sec">Connect your business</h2><p class="ow-note">However your numbers are kept, I only read them.</p><ul class="st-rows" data-ways>${booksSlot()}`
    + `<li class="st-row" data-st="files">${tile("file")}<div class="st-h"><p class="st-k">Your files</p>${files.length ? `<p class="st-v">Send this week's invoices each week. A newer file joins what is here, and a line already here is counted once.</p><ul class="wr-plates">${files.map(plate).join("")}</ul>` : `<p class="st-v">None on file yet.</p>`}${sendMore(w)}</div>`
    + `<label class="ow-save"><input type="file" accept="${FILES}" data-upload multiple hidden><span>Send a file</span></label>`
    + `<p class="ow-said" role="status" aria-live="polite" data-said></p></li></ul>${otherWays()}`
    + `<h2 class="st-sec">Your account</h2><ul class="st-rows">`
    + `<li class="st-row" data-st="ai">${tile("words")}<div class="st-h"><p class="st-k">Your LLM</p><p class="st-v">${esc(ai.on ? ai.said : MCP_UNDER)}</p></div>${connectButton(ai)}</li>`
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
export function peoplePanel({ people = [], log = [], kinds = {}, unsure = [] } = {}) {
  const named = (email) => people.find((p) => p.email === email)?.name ?? null;
  const rows = people.map((p) => `<li class="pp-row"><form class="pp-f" data-person="${esc(p.id)}"><p class="pp-n"><b>${esc(p.name)}</b><span>${esc(p.email)}</span></p>`
    + `<select name="role" aria-label="${esc(p.name)}'s role">${roleOptions(p.role)}</select>${seesBoxes(p.sees_costs, p.sees_prices)}`
    + `<button type="submit" class="ow-save">Save</button><button type="button" class="ow-later" data-person-remove="${esc(p.id)}">Remove</button></form></li>`).join("");
  const seen = log.map((l) => `<tr><td class="st-num">${esc(seenAt(l.at))}</td><td>${named(l.email) ? `${esc(named(l.email))}<br>` : ""}${esc(l.email ?? "Setup, before the first sign-in")}</td><td>${esc(seenSaid(l, kinds, named(l.email)))}</td><td>${esc(l.hidden?.length ? cap(l.hidden.join(" and ")) : "Nothing")}</td></tr>`).join("");
  return `${tile("people")}<div class="st-h"><p class="st-k">Your people</p><p class="st-v">Add someone and they open this with their own sign-in, at hubricon.com/app. Hubricon sends them nothing, so tell them yourself. A change holds from the next thing they open.</p></div>`
    + (unsure.length ? `<p class="st-v" data-unsure>They can't see some numbers on your lists, since those could be money. Open a list to say which are not: ${unsure.slice(0, 6).map((u) => `<a href="${esc(`#business?thing=${encodeURIComponent(u.kind)}`)}">${esc(u.name)}</a>`).join(", ")}${unsure.length > 6 ? ` and ${unsure.length - 6} more` : ""}.</p>` : "")
    + (rows ? `<ul class="pp-l">${rows}</ul>` : "")
    + `<form class="pp-f pp-add" data-person-add><label class="ob-in"><span class="ob-in-l">Name</span><input name="name" maxlength="80" required autocomplete="off"></label>`
    + `<label class="ob-in"><span class="ob-in-l">Work email</span><input name="email" type="email" maxlength="254" required autocomplete="off"></label>`
    + `<label class="ob-in"><span class="ob-in-l">Role</span><select name="role">${roleOptions("sales")}</select></label>${seesBoxes(ROLES.sales.costs, ROLES.sales.prices)}`
    + `<button type="submit" class="ow-save">Add</button><p class="ow-note" data-role-said>${esc(ROLES.sales.means)}</p></form>`
    + `<p class="pp-said" role="status" aria-live="polite" data-people-said></p>`
    + (seen ? `<details class="pp-log"><summary>Who saw what</summary><div class="ws-scroll"><table class="st-keys"><thead><tr><th>When</th><th>Who</th><th>What they opened or did</th><th>Hidden from them</th></tr></thead><tbody>${seen}</tbody></table></div></details>` : "");
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const seenAt = (iso) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const SEEN = { today: "Today", plan: "Your plan", map: "The map", search: "A search", file: "Sent a file", wait: "Left a file out", number: "Said which column is the number", pair: "Said if two invoices are one", take_out: "Took a file back out", own: "Changed the lists", rule: "Changed a rule", rules: "The rules", gap: "Changed the gaps", join: "Answered a join", names: "Said what a name on the invoices is", told: "What you've told Hubris", list: "A list in Hubris", memory: "Changed what Hubris remembers", proposal: "Answered a proposed change", live: "Your connections", changes: "Filled in many at once", work: "Changed who has what", papers: "The papers", month: "What a month came to", page: "A page", pages: "Changed the pages", paper: "Sent or changed a paper", report: "The weekly report" };
const DOWNLOADED = { report: "the weekly report", list: "the list", software: "from your own software:" };
function seenSaid({ what, kind, key }, kinds = {}, by = null) {
  const t = THINGS[kind] ?? (Object.hasOwn(kinds, kind) ? kinds[kind] : null);
  // what somebody changed, kept in words: "Sam took Annual sling inspections off the map"
  if (what === "did") return by ? `${by} ${key}` : cap(String(key));
  if (what === "search") return `Searched for "${key}"`;
  if (what === "list" && key) return `The list: ${key}`;
  if (what === "page" && key) return `The page: ${key}`;
  if (what === "download") return `Downloaded ${DOWNLOADED[kind] ?? `every ${t?.name.toLowerCase() ?? String(kind).replace(/_/g, " ")}`}${key ? ` ${key}` : ""}`;
  if (what === "work" && key) return `Changed who has what on: ${key}`;
  if (what === "print") return `To print, ${String(kind).replace(/_/g, " ")}${key ? `: ${key}` : ""}`;
  if (what === "kind" && t) return `Every ${t.name.toLowerCase()}`;
  if ((what === "thing" || what === "act") && t) return `${what === "act" ? "Changed " : ""}${what === "act" ? t.name.toLowerCase() : t.name}: ${key}`;
  // from before this was kept in words, or a list that is gone since
  if (what === "act" && kind === "gap") return "Answered something on Today";
  if (["kind", "thing", "act"].includes(what)) { const of = String(kind ?? "").replace(/_/g, " "); return what === "kind" ? `The list: ${of}` : `${what === "act" ? "Changed something on" : "One thing on"} ${of || "the map"}${key ? `: ${key}` : ""}`; }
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
 * Connecting the owner's own LLM: one panel, opened from the top bar, from Settings, and from a gap they pressed Build it on with none
 * connected (lib/built_page.js giveClaude). They copy one address into it and press Allow on a page of ours (lib/connect.js), so no key is
 * made, seen or copied here. It closes by itself at the first call their LLM makes (assets/your-llm.js).
 */
export function connectButton(ai = {}) {
  return `<button type="button" class="ow-save" data-mcp-open aria-haspopup="dialog">${ai.used ? "See the connection" : MCP_LABEL}</button>`;
}
export const mcpDialog = (ai = {}) => `<dialog class="mcp-dialog" data-mcp-dialog aria-labelledby="mcp-title">${mcpInside(ai)}</dialog>`;
/** Where Claude's own page for this is, as Anthropic documents it (support.claude.com, read 2026-12-29). No link of theirs opens it filled in. */
const CLAUDE_AT = "https://claude.ai/customize/connectors";
export function mcpInside(ai = {}, address = `${globalThis.location?.origin ?? "https://www.hubricon.com"}/mcp`) {
  const line = (text, main) => `<div class="mcp-line"><code class="mcp-code">${esc(text)}</code><button type="button" class="${main ? "ow-yes" : "ow-save"}" data-mcp-copy="${esc(text)}">Copy</button></div>`;
  const allow = "<p>Press Allow on the Hubricon page that opens.</p>", main = !ai.used;
  const ways = [
    ["Claude", `<p>Copy this address.</p>${line(address, main)}<p>In Claude, press Add, then Add custom connector. Paste it, then press Continue and Add.</p><a class="ow-save mcp-go" href="${CLAUDE_AT}" target="_blank" rel="noopener">Open Claude's connectors</a>${allow}`],
    ["Claude Code", `<p>Paste this in a terminal.</p>${line(`claude mcp add --transport http --scope user hubricon ${address} && claude mcp login hubricon && claude mcp get hubricon`, main)}${allow}`
      + `<details class="lv-others"><summary>It says hubricon is there already</summary><p>Paste this, then the first one again.</p>${line("claude mcp remove hubricon --scope user", false)}</details>`],
  ];
  const how = `<div class="ow-where mcp-ways"><div class="ow-sys-pick" role="radiogroup" aria-label="The LLM you use">${ways.map(([app], i) => `<label class="ow-sys"><input type="radio" name="mcp-app" value="${i}"${i ? "" : " checked"}><span>${app}</span></label>`).join("")}</div>`
    + ways.map(([, body], i) => `<div class="ow-sys-steps mcp-step" data-sys="${i}">${body}</div>`).join("") + `</div>`
    + `<details class="lv-others"><summary>ChatGPT, Gemini or another</summary><p>Claude is the one we have built with. ChatGPT may work with the same address. We have not tried it. No other can connect yet.</p></details>`;
  return `<div class="ask-head"><h2 class="ow-tag" id="mcp-title">${ai.used ? "Your LLM" : esc(MCP_LABEL)}</h2><button type="button" class="ask-close" data-mcp-close aria-label="Close">×</button></div>`
    + (ai.used ? "" : how) + `<p class="ow-line" role="status" aria-live="polite" data-mcp-state>${esc(ai.used ? ai.said : "Waiting for your LLM. This changes by itself once it connects.")}</p>`
    + (ai.used ? `<details class="lv-others"><summary>Connect another</summary>${how}</details>` : "")
    + `<p class="ow-said" role="status" aria-live="polite" data-mcp-said></p>`
    + (ai.on ? `<div class="ow-row"><button type="button" class="mcp-off" data-mcp-off>Turn it off</button></div>` : "");
}

/** The rooms a room key may open: the tabs, then the company menu's; each only once the view holds what it draws. */
const HOLDS = { home: () => true, built: (v) => Boolean(v.yours), wiring: (v) => Boolean(v.wiring || v.seat) };
/** The two tabs Built took the place of (2026-12-19): an old link to either opens Hubris. */
const WAS = { yours: "built", record: "built", build: "built" };

function drawnPage(view, { room: chosen = "home", width, height, phone = false, plan = undefined, alerts = null, sitting = false, introNow = null, desk, root = false } = {}) {
  // the one panel their LLM is connected in, wherever its button stands
  const llm = view.ai && !sitting ? mcpDialog(view.ai) : "";
  if (view.state === "setup") {
    // before Today opens, every screen of the map can be looked at from the first one
    // and what their own Claude wrote opens by its link and from Hubris: a piece may need nothing of their files (docs/build/BUILDER.md)
    const early = chosen === "business" && view.businessMap?.html ? view.businessMap.html : (WAS[chosen] ?? chosen) === "built" && view.made != null ? madeScreen({ piece: "all" }) : null;
    if (early) return `<div class="ow ow-app is-setup${phone ? " is-phone" : ""}" data-room="business">${topBar(view, null, { sitting })}<main class="ow-main ow-wide"><p class="om-back"><a href="#home" data-back>← ${view.path.stage === "map" ? "Back to your map" : "Back to setting up"}</a></p>${early}</main>${llm}</div>`;
    return `<div class="ow ow-app is-setup${phone ? " is-phone" : ""}" data-room="setup">${topBar(view, null, { sitting })}`
      + `<main class="ow-main${view.path.stage === "map" ? " ow-wide" : ""}">${setupScreen(view, { sitting })}</main>${llm}</div>`;
  }
  const room = WAS[chosen] ?? chosen;
  // an account's page is the tree zoomed in, so the tabs keep Today marked while it is open
  if (room === "account" && "account" in view) {
    return `<div class="ow ow-app${phone ? " is-phone" : ""}" data-room="account">${topBar(view, "account")}${introStrip(view.intro, introNow, { away: nothingForThem(view) })}`
      + `<main class="ow-main">${waitReach(view)}${accountPage(view, { width, phone })}</main>${llm}</div>`;
  }
  // Your business: the map of their business, opened from the top of Build (lib/owner_business.js draws it on the server)
  if (room === "business") {
    const map = view.businessMap?.html ?? `<p class="ow-note" role="status">Opening your map.</p>`;
    return `<div class="ow ow-app${phone ? " is-phone" : ""}" data-room="business">${topBar(view, "business")}${introStrip(view.intro, introNow, { away: nothingForThem(view) })}`
      + `<main class="ow-main ow-wide">${waitReach(view)}${map}${root && !view.seat?.map ? customersAt(view, { width, height, phone }) : ""}</main>${llm}</div>`;
  }
  const known = [...view.rooms, ...(view.menu ?? [])].some((r) => r.key === room);
  const here = known && HOLDS[room]?.(view) ? room : "home";
  const body = here === "built" ? builtRoom(view) : here === "wiring" ? settingsRoom(view, { plan, alerts }) : home(view, { desk, phone });
  return `<div class="ow ow-app${phone ? " is-phone" : ""}" data-room="${here}">${topBar(view, here)}${here === "home" ? "" : introStrip(view.intro, introNow, { away: nothingForThem(view) })}`
    + `<main class="ow-main">${here === "home" && !view.seat?.map || here === "wiring" ? "" : waitReach(view)}${body}</main>${llm}</div>`;
}
/** The page, with the words the owner's own AI wrote marked wherever they are on it (lib/ai_gate.js). */
export const ownerPage = (view, how) => drawn(drawnPage(view, how), view.ai_words);
