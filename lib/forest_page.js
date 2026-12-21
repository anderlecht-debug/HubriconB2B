/**
 * The Forest's markup (docs/history/SPEC.md section 12, task 8a), a pure function of lib/forest.js's view.
 * The browser (assets/forest-app.js) and the still frames (scripts/forest-still.mjs) draw the same thing.
 *
 *   forestPage(view, { room, width, phone, money, learning, log, push, caller, callerUi }) -> the page; room
 *     is "forest" (the default), "money", "learning", "activity" or "caller", each drawn from its own view
 *     (lib/forest_rooms.js; the caller's from lib/caller_data.js, drawn by lib/caller_page.js);
 *     push is this device's alerts (pushPanel), drawn at the foot of ALERTS once the browser has said
 *   pushPanel(state)                   -> this device's alerts, on or off (task 8c)
 *   viewingStrip(business)             -> the strip across a client's own screens, with the way back
 *
 * The rail shows the rooms built so far: the Forest, Money and Learning (task 8b), Argo (docs/build/ARGO.md), and the
 * Caller (task 9b).
 */
import { FEE_CENTS, usd } from "./forest.js";
import { MARK } from "./owner_page.js";
import { drawForest, drawStage } from "./tree.js";
import { callerBody } from "./caller_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const FOREST_ROOMS = [{ key: "forest", name: "Forest", label: "ALL CLIENTS" }, { key: "money", name: "Money", label: "MRR" },
  { key: "learning", name: "Learning", label: "WHAT THEY SAID" }, { key: "argo", name: "Argo", label: "RELEASES" }, { key: "caller", name: "Caller", label: "300 A DAY" }];

const EMBLEMS = {
  // three trees of different heights on one ground line
  forest: `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">`
    + `<path d="M3 27.5h26" stroke-width="1.1"/><path d="M9 27.5v-6M16 27.5v-9M23.5 27.5v-5" stroke-width="1.1"/>`
    + `<path d="M5 20c-1.5-3 .5-6 4-6.5c3.5.5 5.5 3.5 4 6.5c-1 1.5-7 1.5-8 0z" stroke-width=".9"/>`
    + `<path d="M11 15.5c-2-4 .5-9 5-9.5c4.5.5 7 5.5 5 9.5c-1.5 2-8.5 2-10 0z" stroke-width=".9"/>`
    + `<path d="M20 21.5c-1-2.5.5-5 3.5-5.5c3 .5 4.5 3 3.5 5.5c-1 1.2-6 1.2-7 0z" stroke-width=".9"/>`
    + `<path d="M17.5 10l1.5 1M18 13l1.6.8M7.5 17l1.4.8M24.5 18.5l1.2.6" stroke-width=".5"/></svg>`,
  // a coin with its milled edge and a dollar engraved on it
  money: `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">`
    + `<circle cx="16" cy="16" r="12" stroke-width="1.1"/><circle cx="16" cy="16" r="9.6" stroke-width=".6" stroke-dasharray="1 1.2"/>`
    + `<path d="M19 12.2c-.8-1-2-1.5-3.2-1.5c-1.8 0-3.1.9-3.1 2.3c0 3.2 6.6 1.7 6.6 5c0 1.4-1.4 2.4-3.3 2.4c-1.4 0-2.7-.6-3.4-1.6M16 8.8v14.4" stroke-width="1"/></svg>`,
  // an open book, its pages lined
  learning: `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">`
    + `<path d="M16 9c-3-2-7.5-2.5-12-1.5v16c4.5-1 9-.5 12 1.5c3-2 7.5-2.5 12-1.5v-16c-4.5-1-9-.5-12 1.5zM16 9v16" stroke-width="1.1"/>`
    + `<path d="M7 12c2-.3 4-.1 6 .6M7 15c2-.3 4-.1 6 .6M7 18c2-.3 4-.1 6 .6M19 12.6c2-.7 4-.9 6-.6M19 15.6c2-.7 4-.9 6-.6M19 18.6c2-.7 4-.9 6-.6" stroke-width=".5"/></svg>`,
  // a ship's hull under one sail, on a line of water: what carries each release to every business
  argo: `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">`
    + `<path d="M4 20.5h24l-3.5 5h-17z" stroke-width="1.1"/><path d="M16 20.5V5M16 6.5l8 11.5h-8" stroke-width="1"/><path d="M16 9l-6 9h6" stroke-width=".7"/>`
    + `<path d="M3 28.5c2 0 2-1 4-1s2 1 4 1s2-1 4-1s2 1 4 1s2-1 4-1s2 1 4 1" stroke-width=".6"/></svg>`,
  // a desk telephone's handset on its cradle, the dial engraved
  caller: `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">`
    + `<path d="M5 11.5c0-2.5 4.5-4.5 11-4.5s11 2 11 4.5v1.5h-5v-2c-1.5-.7-3.7-1-6-1s-4.5.3-6 1v2H5z" stroke-width="1.1"/>`
    + `<path d="M8 15.5l-2 9h20l-2-9z" stroke-width="1.1"/><circle cx="16" cy="20" r="3" stroke-width=".9"/>`
    + `<path d="M16 17.6v.4M18.1 18.8l-.3.2M18.1 21.2l-.3-.2M13.9 18.8l.3.2M13.9 21.2l.3-.2M16 22v.4" stroke-width=".5"/></svg>`,
};

function rail(here = "forest") {
  const rooms = FOREST_ROOMS.map((r) => `<a class="ow-room${r.key === here ? " is-here" : ""}" href="#${r.key === "forest" ? "" : r.key}"${r.key === "forest" ? " data-forest-home" : ""}${r.key === here ? ' aria-current="page"' : ""}>`
    + `${EMBLEMS[r.key]}<span class="ow-room-name">${esc(r.name)}</span><span class="ow-room-k">${esc(r.label)}</span></a>`).join("");
  return `<nav class="ow-rail" aria-label="Rooms"><a class="ow-mark" href="#" data-forest-home aria-label="Hubricon">${MARK}</a>${rooms}</nav>`;
}

function top(title) {
  return `<header class="ow-top"><p class="ow-business">${esc(title)}</p>`
    + `<span class="ow-pulse" role="img" aria-label="Live"><i></i></span></header>`;
}

/** CASH and PIPELINE: a monospace label over a Newsreader figure. */
function figures(view, phone) {
  const stages = view.pipeline.map((s, i) => `<li class="fo-stage-k" data-stage="${s.key}">${drawStage(i, { size: phone ? 40 : 52 })}`
    + `<b>${s.count}</b><span>${esc(s.label)}</span></li>`).join("");
  return `<div class="fo-figs">`
    + `<div class="fo-fig"><p class="fo-k">CASH</p><p class="fo-n">${view.cash == null ? "Not read" : `<span class="ow-money">${esc(view.cash)}</span>`}</p></div>`
    + `<div class="fo-fig fo-pipe"><p class="fo-k">PIPELINE</p><ol class="fo-stages">${stages}</ol></div></div>`;
}

function alerts(view, push) {
  const rows = view.alerts.map((a) => `<li class="fo-alert"><p>${esc(a.say)}</p>`
    + (a.fix ? `<a class="fo-fix" href="${a.client ? `#client=${encodeURIComponent(a.client)}` : esc(a.href ?? "#")}">${esc(a.fix)}</a>` : "") + `</li>`).join("");
  return `<section class="fo-panel" data-alerts><h2 class="fo-k">ALERTS</h2>`
    + (rows ? `<ul class="fo-alerts">${rows}</ul>` : `<p class="fo-quiet">Nothing needs you.</p>`)
    + `<div class="fo-push" data-push${push ? "" : " hidden"}>${push ? pushPanel(push) : ""}</div></section>`;
}

/**
 * This device's alerts (task 8c): a Meet booked, a card saved, a broken connection,
 * the ordering fallback, a pause or a cancel. state is what the browser said: off, on, blocked, iphone
 * (Safari outside the Home Screen app) or unsupported.
 */
export function pushPanel(state) {
  const body = {
    off: `<button type="button" class="fo-fix" data-push-on>Alert me on this device</button>`,
    on: `<p class="fo-quiet">This device is alerted.</p><button type="button" class="fo-fix" data-push-off>Stop alerts here</button>`,
    blocked: `<p class="fo-quiet">This browser blocks alerts from Hubricon. Allow them in its settings for this site.</p>`,
    iphone: `<p class="fo-quiet">On an iPhone, alerts come to the Forest on your Home Screen: in Safari, tap Share, then Add to Home Screen, and turn them on there.</p>`,
    unsupported: `<p class="fo-quiet">This browser can't show alerts. They come to your email.</p>`,
  }[state] ?? "";
  return `<p class="fo-quiet">A Meet booked, a card saved, a broken connection, the ordering fallback, a pause or a cancel.</p>`
    + `${body}<p class="fo-quiet" role="status" aria-live="polite" data-push-said></p>`;
}

function calling(view) {
  const c = view.calling;
  const cell = (k, v) => `<div><dt>${k}</dt><dd>${v == null ? "&#8212;" : esc(v)}</dd></div>`;
  return `<section class="fo-panel" data-calling><h2 class="fo-k">TODAY'S CALLS</h2>`
    + `<dl class="fo-calls">${cell("Dials", c?.dials)}${cell("Pickups", c?.pickups)}${cell("Conversations", c?.conversations)}${cell("Meets booked", c?.meets)}</dl>`
    + `<p class="fo-buffer">${c?.bufferDays == null ? "The list engine will keep the buffer here, in days." : `${c.bufferDays} days on the list${c.bufferDays < 5 ? ". Under five: build more." : "."}`}</p>`
    + (c?.ready ? `<a class="btn" href="#caller" data-start-calling>Start calling</a>` : `<button class="btn" type="button" data-start-calling disabled>Start calling</button>`) + `</section>`;
}

function activity(view) {
  const time = (iso) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" }).format(new Date(iso));
  const rows = view.activity.map((a) => `<li><span class="fo-at">${esc(time(a.at))}</span><span><a href="#client=${encodeURIComponent(a.client)}">${esc(a.name)}</a> ${esc(a.line)}</span></li>`).join("");
  return `<section class="fo-panel" data-activity><h2 class="fo-k">ACTIVITY</h2>`
    + (rows ? `<ol class="fo-log">${rows}</ol>` : `<p class="fo-quiet">Hubris's actions will show here.</p>`)
    + `<a class="fo-more" href="#activity">Every action</a></section>`;
}

/** The work across every client this month (section 12, the page's third part): the files and their own AI. */
function columns(c) {
  if (!c) return "";
  const col = (key, title, rows) => `<section class="fo-col" data-col="${key}"><h2 class="fo-k">${title}</h2><dl>`
    + rows.map((r) => `<div><dt>${esc(r.k)}</dt><dd>${r.money ? `<span class="ow-money">${esc(r.v)}</span>` : esc(r.v)}</dd></div>`).join("") + `</dl></section>`;
  return `<div class="fo-cols">${col("infrastructure", "INFRASTRUCTURE", c.infrastructure)}</div>`;
}

const day = (iso) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" }).format(new Date(iso));
const clientLink = (id, name) => (id ? `<a href="#client=${encodeURIComponent(id)}">${esc(name)}</a>` : esc(name));

/** Money: MRR, six months billed, exits, failed payments, cost per client. */
export function moneyRoom(m) {
  if (!m) return `<section class="fo-room" data-room-body="money"><h1 class="ow-greeting">Money</h1><p class="fo-quiet">Reading the money.</p></section>`;
  const top = Math.max(1, ...m.months.map((x) => x.billedCents));
  const bars = m.months.map((x) => `<li><span class="fo-bar-k">${esc(x.label)}</span>`
    + `<span class="fo-bars"><i class="is-billed" style="width:${(x.billedCents / top * 100).toFixed(1)}%"></i></span>`
    + `<span class="fo-bar-v"><span class="ow-money">${esc(x.billed)}</span> billed</span></li>`).join("");
  const list = (rows, empty, line) => (rows.length ? `<ul class="fo-list">${rows.map(line).join("")}</ul>` : `<p class="fo-quiet">${empty}</p>`);
  return `<section class="fo-room" data-room-body="money"><h1 class="ow-greeting">Money</h1>`
    + `<div class="fo-figs fo-figs-2"><div class="fo-fig"><p class="fo-k">MRR</p><p class="fo-n"><span class="ow-money">${esc(m.mrr)}</span></p><p class="fo-quiet">${m.paying} paying, at ${esc(usd(FEE_CENTS))} a month</p></div></div>`
    + `<section class="fo-panel"><h2 class="fo-k">BILLED</h2><ol class="fo-months">${bars}</ol></section>`
    + `<div class="fo-two">`
    + `<section class="fo-panel"><h2 class="fo-k">PAUSES AND CANCELLATIONS</h2>${list(m.exits, "Every client is on their plan.", (e) => `<li><span class="fo-at">${esc(day(e.at))}</span><span>${clientLink(e.client, e.name)} ${esc(e.what.toLowerCase())}.${e.said ? ` <q>${esc(e.said)}</q>` : ""}</span></li>`)}</section>`
    + `<section class="fo-panel"><h2 class="fo-k">FAILED PAYMENTS</h2>${list(m.failed, "Every invoice is paid or inside its week.", (f) => `<li><span class="fo-at">${esc(day(f.at))}</span><span>${clientLink(f.client, f.name)} ${esc(f.amount)}: ${esc(f.state.toLowerCase())}.</span></li>`)}</section>`
    + `</div>`
    + `<section class="fo-panel"><h2 class="fo-k">COST PER CLIENT THIS MONTH</h2>${list(m.costs, "The first client's costs show here.", (c) => `<li><span>${clientLink(c.client, c.name)}</span><span class="fo-cost">${esc(c.cost)}${c.minutes ? ` · ${c.minutes} min` : ""}</span></li>`)}`
    + `<p class="fo-quiet">${esc(m.rateSaid)}.</p></section>`
    + `<section class="fo-panel"><h2 class="fo-k">AI THIS MONTH</h2>${list(m.ai ?? [], "Each client's AI spend shows here once Hubris builds on your key.", (a) => `<li class="is-${esc(a.state)}"><span>${clientLink(a.client, a.name)}</span><span class="fo-cost">${esc(a.said)}${a.builds ? ` · ${a.builds} build${a.builds === 1 ? "" : "s"}` : ""}${a.state === "reached" ? " · limit reached" : a.state === "near" ? " · near the limit" : ""}</span></li>`)}`
    + `${m.aiSaid ? `<p class="fo-quiet">${esc(m.aiSaid)}.</p>` : ""}</section></section>`;
}

/** Argo: every business's release, its files, and each kept list's state on them (lib/forest_rooms.js argoView). */
const ARGO_STATE = { held: "held", recalled: "showing its earlier version", needs: "waits for", quiet: "nobody today", shows: "shows" };
export function argoRoom(a) {
  if (!a) return `<section class="fo-room" data-room-body="argo"><h1 class="ow-greeting">Argo</h1><p class="fo-quiet">Reading each business's last run.</p></section>`;
  const fig = (k, n, said) => `<div class="fo-fig"><p class="fo-k">${k}</p><p class="fo-n">${n}</p><p class="fo-quiet">${said}</p></div>`;
  const state = (l) => `${ARGO_STATE[l.state] ?? l.state}${l.state === "shows" ? ` ${l.total}` : ""}${l.why ? `${l.state === "needs" ? " " : ": "}${l.why}` : ""}`;
  const list = (l) => `<li class="is-${esc(l.state)}"><span>${esc(l.name)}</span><span class="fo-cost">${esc(state(l))}</span></li>`;
  const ran = (b) => (b.at ? `${b.silent ? `No word since ${day(b.at)}` : `Checked ${day(b.at)}`}, on release ${b.release}. ${b.files_to ? `Invoices to ${day(`${b.files_to}T18:00:00Z`)}.` : "No invoices yet."}${b.stale ? " A file is due." : ""}` : b.broken ? "" : "Its agent has not run yet.") + (b.broken ? `${b.at ? " " : ""}Its run on ${day(b.broken)} failed${b.at ? ", so this is from before it" : ""}.` : "");
  const panel = (b) => `<section class="fo-panel"><h2 class="fo-k">${esc(b.business.toUpperCase())}</h2><p class="fo-quiet">${esc(ran(b))}</p>`
    + (b.lists.length ? `<ul class="fo-list">${b.lists.map(list).join("")}</ul>` : b.at ? `<p class="fo-quiet">No lists kept yet.</p>` : "") + `</section>`;
  const off = a.held + a.recalled;
  return `<section class="fo-room" data-room-body="argo"><h1 class="ow-greeting">Argo</h1>`
    + `<div class="fo-figs fo-figs-2">${fig("LISTS THIS RELEASE BROKE", off, off ? `${a.held} held, ${a.recalled} showing the earlier version` : a.broken ? "none on the runs that finished" : "every kept list works as it was kept")}`
    + fig("GONE SILENT", a.silent, "businesses whose agent has not reported in two days")
    + (a.broken ? fig("RUNS FAILED", a.broken, "businesses whose last run failed") : "") + `</div>`
    + `<section class="fo-panel"><h2 class="fo-k">RELEASES RUNNING</h2>${a.releases.length ? `<ul class="fo-list">${a.releases.map((r) => `<li><span>${esc(r.release)}</span><span class="fo-cost">${r.businesses} business${r.businesses === 1 ? "" : "es"}</span></li>`).join("")}</ul>` : `<p class="fo-quiet">Each business shows here after its agent's first run.</p>`}</section>`
    + a.businesses.map(panel).join("") + `</section>`;
}

/** Learning: discovery answers and objections. */
export function learningRoom(l) {
  if (!l) return `<section class="fo-room" data-room-body="learning"><h1 class="ow-greeting">Learning</h1><p class="fo-quiet">Reading what they said.</p></section>`;
  const list = (rows, empty, line) => (rows.length ? `<ul class="fo-list">${rows.map(line).join("")}</ul>` : `<p class="fo-quiet">${empty}</p>`);
  return `<section class="fo-room" data-room-body="learning"><h1 class="ow-greeting">Learning</h1>`
    + `<section class="fo-panel"><h2 class="fo-k">FROM THE DEMOS</h2>${list(l.discovery, "Each demo's discovery answers will show here, in the buyer's words.", (d) => `<li><span class="fo-at">${esc(day(d.at))}</span><span><b>${esc(d.who)}</b>. ${esc(d.question)} <q>${esc(d.answer)}</q></span></li>`)}</section>`
    + `<section class="fo-panel"><h2 class="fo-k">OBJECTIONS ON CALLS</h2>${list(l.objections, "Objections logged on cold calls will show here, word for word.", (o) => `<li><span class="fo-at">${esc(day(o.at))}</span><span><b>${esc(o.who)}</b> <q>${esc(o.said)}</q></span></li>`)}</section></section>`;
}

/** The activity log: every action across all clients, newest first, searchable. */
export function activityRoom(log) {
  const rows = (log?.rows ?? []).map((r) => `<li><span class="fo-at">${esc(day(r.at))} ${esc(new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" }).format(new Date(r.at)))}</span>`
    + `<span>${r.client ? `${clientLink(r.client, r.name)} ` : ""}${esc(r.line)}</span></li>`).join("");
  const said = !log ? "Reading the log." : log.total > log.rows.length ? `The newest ${log.rows.length} of ${log.total}.` : `${log.total} in the last 30 days.`;
  return `<section class="fo-room" data-room-body="activity"><h1 class="ow-greeting">Every action</h1>`
    + `<form class="fo-find" data-log-search role="search"><label class="sr-only" for="log-q">Search</label>`
    + `<input id="log-q" class="fo-search" type="search" name="q" placeholder="A client, an action, MCP" value="${esc(log?.q ?? "")}"><button class="btn" type="submit">Search</button></form>`
    + `<p class="fo-quiet">${esc(said)}</p>${rows ? `<ol class="fo-log fo-log-all">${rows}</ol>` : ""}</section>`;
}

export function forestPage(view, { room = "forest", width = 1120, phone = false, money = null, learning = null, argo = null, log = null, push = null, caller = null, callerUi = {} } = {}) {
  if (room === "caller") {
    return `<div class="ow fo fo-caller${phone ? " is-phone" : ""}" data-room="caller">${rail("caller")}<main class="ow-main">${callerBody(caller, callerUi)}</main></div>`;
  }
  if (room === "money" || room === "learning" || room === "argo" || room === "activity") {
    const body = room === "money" ? moneyRoom(money) : room === "learning" ? learningRoom(learning) : room === "argo" ? argoRoom(argo) : activityRoom(log);
    const title = room === "money" ? "Money" : room === "learning" ? "Learning" : room === "argo" ? "Argo" : "Every action";
    return `<div class="ow fo${phone ? " is-phone" : ""}" data-room="${room}">${rail(room === "activity" ? "forest" : room)}${top(title)}<main class="ow-main">${body}</main></div>`;
  }
  // the forest takes what the right column leaves: 1120 less 320 and the gap between them
  const forestWidth = phone ? width : Math.max(300, width - 320 - 40);
  const f = drawForest(view.trees, { width: forestWidth, phone });
  const search = view.trees.length > 60 ? `<input class="fo-search" type="search" placeholder="Find a client" aria-label="Find a client" data-forest-search>` : "";
  const body = `<section class="fo-page">`
    + `<div class="hb-band fo-star"><p class="fo-star-n"><span class="ow-money">${esc(view.billed)}</span> billed in ${esc(view.month)}</p></div>`
    + `<p class="fo-health" data-health>${esc(view.health)}</p>`
    + figures(view, phone)
    + `<div class="fo-grid"><div class="fo-left"><figure class="fo-forest">${search}<div class="fo-scroll">${f.svg}</div></figure>${columns(view.columns)}</div>`
    + `<aside class="fo-side">${alerts(view, push)}${calling(view)}${activity(view)}</aside></div></section>`;
  return `<div class="ow fo${phone ? " is-phone" : ""}" data-room="forest">${rail()}${top("The Forest")}<main class="ow-main">${body}</main></div>`;
}

/** Across the top of a client's own screens while Hagen views them, read-only. */
export function viewingStrip(business) {
  return `<div class="fo-viewing" role="note"><span>Viewing as ${esc(business)}</span><a href="#" data-forest-home>Back to the Forest</a></div>`;
}
