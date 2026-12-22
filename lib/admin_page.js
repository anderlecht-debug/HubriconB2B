/**
 * The private page's markup, a pure function of lib/admin.js's view: Hagen's own page at /admin, in the owner app's
 * workspace look (assets/owner.css) with its few parts of its own in assets/admin.css. The browser
 * (assets/admin-app.js) and the still frames (scripts/admin-still.mjs) draw the same thing.
 *
 *   adminPage(view, { room, phone, money, demos, argo, log, push, caller, callerUi, teams, teamsUi, booked, dropped }) -> the page; room
 *     is "clients" (the default), "money", "demos", "caller", "teams", "argo" or "activity", each drawn from its own view
 *     (lib/admin_rooms.js; the calls room's from lib/caller_data.js, drawn by lib/caller_page.js; the
 *     teams room's from lib/team_data.js, drawn by lib/team_page.js);
 *     push is this device's alerts (pushPanel), drawn at the foot of the alerts once the browser has said;
 *     booked or dropped is one Meet or one dropped file, opened from an alert or from the demos
 *   pushPanel(state)                   -> this device's alerts, on or off
 *   viewingStrip(business)             -> the strip across a client's own screens, with the way back
 */
import { FEE_CENTS, usd } from "./admin.js";
import { MARK } from "./owner_page.js";
import { teamsRoom } from "./team_page.js";
import { bookedPanel, callerBody, droppedPanel } from "./caller_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const ADMIN_ROOMS = [{ key: "clients", name: "Clients" }, { key: "money", name: "Money" }, { key: "demos", name: "Demos" }, { key: "caller", name: "Calls" }, { key: "teams", name: "Teams" }, { key: "argo", name: "Argo" }];
/** Past this many clients, their table gains a search field. */
export const SEARCH_PAST = 20;

/** The bar: the mark and the name, the rooms (along the foot on a phone), and signing out behind the initial. */
function bar(here) {
  const rooms = ADMIN_ROOMS.map((r) => `<a class="ow-tab${r.key === here ? " is-here" : ""}" href="#${r.key === "clients" ? "" : r.key}"${r.key === "clients" ? " data-admin-home" : ""}${r.key === here ? ' aria-current="page"' : ""}>${esc(r.name)}</a>`).join("");
  return `<header class="ow-top"><div class="ow-hub"><span class="ow-pulse ow-ring" aria-hidden="true">${MARK}</span><div class="ow-hub-w"><p class="ow-business">Hubricon</p></div></div>`
    + `<nav class="ow-tabs" aria-label="Rooms">${rooms}</nav>`
    + `<details class="ow-menu" data-menu><summary class="ow-me" aria-label="The menu"><span class="ow-initial" aria-hidden="true">H</span></summary>`
    + `<div class="ow-menu-b"><button type="button" class="ow-menu-out" data-sign-out>Sign out</button></div></details></header>`;
}
const frame = (room, here, body, phone) => `<div class="ow ow-app hq${phone ? " is-phone" : ""}" data-room="${room}">${bar(here)}<main class="ow-main">${body}</main></div>`;

const zone = "America/Chicago";
const day = (iso, timeZone = zone) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone }).format(new Date(iso));
const time = (iso, timeZone = zone) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone }).format(new Date(iso));
const when = (iso, timeZone = zone) => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone, timeZoneName: "short" }).format(new Date(iso));
const clientLink = (id, name) => (id ? `<a href="#client=${encodeURIComponent(id)}">${esc(name)}</a>` : esc(name));

const quiet = (said) => `<p class="hq-quiet">${said}</p>`;
const head = (title, line = "", attr = "") => `<header class="ow-head"><h1 class="ow-greeting">${esc(title)}</h1>${line ? `<p class="ow-line"${attr}>${esc(line)}</p>` : ""}</header>`;
const card = (label, body, { attr = "", side = "", flush = false } = {}) => `<section class="ws-card"${attr}><div class="ws-card-h"><h2 class="ws-label">${esc(label)}</h2>${side}</div>${flush ? body : `<div class="hq-b">${body}</div>`}</section>`;
const figures = (figs) => `<div class="ws-figures">${figs.map((f) => `<div class="ws-figure"><p class="ws-label">${esc(f.k)}</p><p class="ws-figure-v">${esc(f.v)}</p>${f.said ? quiet(esc(f.said)) : ""}</div>`).join("")}</div>`;
const list = (rows, empty, line) => (rows.length ? `<ul class="hq-list">${rows.map(line).join("")}</ul>` : quiet(empty));
const table = (cols, rows) => `<div class="ws-scroll"><table class="ws-table"><thead><tr>${cols.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
const chip = (said, kind) => `<span class="ws-state is-${kind}">${esc(said)}</span>`;

// ── Clients: the first room ──
function clients(view) {
  const stands = (c) => (c.paused ? chip(`Paused until ${day(c.pausedUntil)}`, "quiet") : c.stage === "paying" ? chip("Paying", "good") : c.stage === "card" ? chip("Signed", "plain") : chip("Set up", "quiet"));
  const rows = view.clients.map((c) => `<tr data-client="${esc(c.id)}"><th scope="row">${clientLink(c.id, c.name)}</th><td>${stands(c)}</td><td>${esc(day(c.joined))}</td><td>${c.files.due ? `<b>${esc(c.files.say)}</b>` : esc(c.files.say)}</td></tr>`);
  const search = rows.length > SEARCH_PAST ? `<input class="hq-search" type="search" placeholder="Find a client" aria-label="Find a client" data-client-search>` : "";
  const work = view.work ? `<p class="hq-foot">${view.work.map((r) => `${esc(r.k)}: <b>${esc(r.v)}</b>`).join(" · ")}, this month.</p>` : "";
  return card("Clients", rows.length ? table(["Client", "Status", "Since", "Files"], rows) + work : `<div class="hq-b">${quiet("Each client shows here from the day they sign, and opens their own screens.")}</div>`, { side: search, flush: true });
}

function alerts(view, push) {
  const rows = view.alerts.map((a) => `<li class="hq-alert"><p>${esc(a.say)}</p>`
    + (a.fix ? `<a class="hq-fix" href="${a.client ? `#client=${encodeURIComponent(a.client)}` : esc(a.href ?? "#")}">${esc(a.fix)}</a>` : "") + `</li>`).join("");
  return card("Alerts", (rows ? `<ul class="hq-alerts">${rows}</ul>` : quiet("Nothing needs you."))
    + `<div class="hq-push" data-push${push ? "" : " hidden"}>${push ? pushPanel(push) : ""}</div>`, { attr: " data-alerts" });
}

/**
 * This device's alerts: a demo booked, a client signed, a file that broke, a pause or a cancel. state is what the
 * browser said: off, on, blocked, iphone (Safari outside the Home Screen app) or unsupported.
 */
export function pushPanel(state) {
  const body = {
    off: `<button type="button" class="hq-fix" data-push-on>Alert me on this device</button>`,
    on: `<p class="hq-quiet">This device is alerted.</p><button type="button" class="hq-fix" data-push-off>Stop alerts here</button>`,
    blocked: `<p class="hq-quiet">This browser blocks alerts from Hubricon. Allow them in its settings for this site.</p>`,
    iphone: `<p class="hq-quiet">On an iPhone, alerts need this page on your Home Screen: in Safari, tap Share, then Add to Home Screen, and turn them on there.</p>`,
    unsupported: `<p class="hq-quiet">This browser can't show alerts. They come to your email.</p>`,
  }[state] ?? "";
  return `<p class="hq-quiet">A demo booked, a client signed, a file that broke, a pause or a cancel.</p>`
    + `${body}<p class="hq-quiet" role="status" aria-live="polite" data-push-said></p>`;
}

function calling(view) {
  const c = view.calling;
  const cell = (k, v) => `<div><dt>${k}</dt><dd>${v == null ? "0" : esc(v)}</dd></div>`;
  return card("Today's calls", `<dl class="hq-calls">${cell("Dials", c?.dials)}${cell("Pickups", c?.pickups)}${cell("Conversations", c?.conversations)}${cell("Demos booked", c?.meets)}</dl>`
    + quiet(c?.bufferDays == null ? "No call list yet." : `${c.bufferDays} ${c.bufferDays === 1 ? "day" : "days"} of new leads on the list.`)
    + (c?.ready ? `<a class="ow-action" href="#caller" data-start-calling>Start calling</a>` : ""), { attr: " data-calling" });
}

function activity(view) {
  const rows = view.activity.map((a) => `<li><span class="hq-at">${esc(time(a.at))}</span><span>${clientLink(a.client, a.name)} ${esc(a.line)}</span></li>`).join("");
  return card("Activity", (rows ? `<ol class="hq-log">${rows}</ol>` : quiet("What Hubris does for each client shows here.")) + `<a class="hq-more" href="#activity">Every action</a>`, { attr: " data-activity" });
}

function clientsRoom(view, push) {
  const n = Object.fromEntries(view.pipeline.map((s) => [s.key, s.count]));
  return head("Clients", view.health, " data-health")
    + figures([{ k: `Billed in ${view.month}`, v: view.billed }, { k: "In Stripe", v: view.cash ?? "Not read" },
      { k: "Demos booked", v: n.booked }, { k: "Demos held", v: n.demoed }, { k: "Signed", v: n.card }, { k: "Paying", v: n.paying }])
    + `<div class="hq-cols"><div class="hq-main">${clients(view)}</div><aside class="hq-side">${alerts(view, push)}${calling(view)}${activity(view)}</aside></div>`;
}

/** Money: MRR, six months billed, exits, failed payments, cost per client. */
export function moneyRoom(m) {
  if (!m) return head("Money", "Reading the money.");
  const top = Math.max(1, ...m.months.map((x) => x.billedCents));
  const bars = m.months.map((x) => `<li><span class="hq-at">${esc(x.label)}</span><span class="hq-bar"><i style="width:${(x.billedCents / top * 100).toFixed(1)}%"></i></span><span class="hq-bar-v">${esc(x.billed)}</span></li>`).join("");
  return head("Money")
    + figures([{ k: "MRR", v: m.mrr, said: `${m.paying} paying, at ${usd(FEE_CENTS)} a month` }])
    + card("Billed", `<ol class="hq-months">${bars}</ol>`)
    + `<div class="hq-two">`
    + card("Pauses and cancellations", list(m.exits, "Every client is on their plan.", (e) => `<li><span class="hq-at">${esc(day(e.at))}</span><span>${clientLink(e.client, e.name)} ${esc(e.what.toLowerCase())}.${e.said ? ` <q>${esc(e.said)}</q>` : ""}</span></li>`))
    + card("Failed payments", list(m.failed, "Every invoice is paid or inside its week.", (f) => `<li><span class="hq-at">${esc(day(f.at))}</span><span>${clientLink(f.client, f.name)} ${esc(f.amount)}: ${esc(f.state.toLowerCase())}.</span></li>`))
    + card("Cost per client this month", list(m.costs, "The first client's costs show here.", (c) => `<li><span>${clientLink(c.client, c.name)}</span><span class="hq-v">${esc(c.cost)}${c.minutes ? ` · ${c.minutes} min` : ""}</span></li>`) + quiet(`${esc(m.rateSaid)}.`))
    + card("AI this month", list(m.ai ?? [], "Each client's AI spend shows here once Hubris builds on your key.", (a) => `<li class="is-${esc(a.state)}"><span>${clientLink(a.client, a.name)}</span><span class="hq-v">${esc(a.said)}${a.builds ? ` · ${a.builds} build${a.builds === 1 ? "" : "s"}` : ""}${a.state === "reached" ? " · limit reached" : a.state === "near" ? " · near the limit" : ""}</span></li>`)
      + (m.aiSaid ? quiet(`${esc(m.aiSaid)}.`) : ""))
    + `</div>`;
}

/** Demos: the ones coming, the last two weeks', and what buyers said. One Meet or one dropped file opens over it. */
const DEMO_STATE = { held: ["Held", "good"], missed: ["They didn't come", "bad"], cancelled: ["Cancelled", "quiet"] };
export function demosRoom(d, { booked = null, dropped = null } = {}) {
  if (booked || dropped) return `<p class="hq-back"><a href="#demos">All demos</a></p><section class="ws-card hq-one">${booked ? bookedPanel(booked) : droppedPanel(dropped)}</section>`;
  if (!d) return head("Demos", "Reading the demos.");
  const open = (m) => `<th scope="row"><a href="#meet=${encodeURIComponent(m.id)}">${esc(m.business)}</a>${m.first ? ` <span class="hq-quiet">${esc(m.first)}</span>` : ""}</th>`;
  const coming = d.coming.map((m) => `<tr>${open(m)}<td>${esc(when(m.at, m.tz))}</td><td>${esc(m.city ?? "")}</td><td>${esc(m.from)}</td></tr>`);
  const past = d.past.map((m) => `<tr>${open(m)}<td>${chip(...(DEMO_STATE[m.state] ?? ["Not marked", "plain"]))}</td><td>${esc(when(m.at, m.tz))}</td><td>${esc(m.from)}</td></tr>`);
  return head("Demos", !d.coming.length ? "No demo is booked." : `${d.coming.length === 1 ? "One demo is" : `${d.coming.length} demos are`} booked. Open one for the invite, the text to send and the demo itself.`)
    + card("Coming up", coming.length ? table(["Business", "When, in their time", "City", "Booked from"], coming) : `<div class="hq-b">${quiet("A demo booked on a call or on the site shows here.")}</div>`, { flush: true, attr: " data-coming" })
    + card("The last two weeks", past.length ? table(["Business", "What happened", "When", "Booked from"], past) : `<div class="hq-b">${quiet("None yet.")}</div>`, { flush: true, attr: " data-past" })
    + `<div class="hq-two">`
    + card("What they said on demos", list(d.discovery, "Each demo's answers show here, in the buyer's words.", (x) => `<li><span class="hq-at">${esc(day(x.at))}</span><span><b>${esc(x.who)}</b>. ${esc(x.question)} <q>${esc(x.answer)}</q></span></li>`))
    + card("Objections on calls", list(d.objections, "Objections logged on calls show here, word for word.", (o) => `<li><span class="hq-at">${esc(day(o.at))}</span><span><b>${esc(o.who)}</b> <q>${esc(o.said)}</q></span></li>`))
    + `</div>`;
}

/** Argo: every business's release, its files, and each kept list's state on them (lib/admin_rooms.js argoView). */
const ARGO_STATE = { held: "held", recalled: "showing its earlier version", needs: "waits for", quiet: "nobody today", shows: "shows" };
export function argoRoom(a) {
  if (!a) return head("Argo", "Reading each business's last run.");
  const state = (l) => `${ARGO_STATE[l.state] ?? l.state}${l.state === "shows" ? ` ${l.total}` : ""}${l.why ? `${l.state === "needs" ? " " : ": "}${l.why}` : ""}`;
  const line = (l) => `<li class="is-${esc(l.state)}"><span>${esc(l.name)}</span><span class="hq-v">${esc(state(l))}</span></li>`;
  const ran = (b) => (b.at ? `${b.silent ? `No word since ${day(b.at)}` : `Checked ${day(b.at)}`}, on release ${b.release}. ${b.files_to ? `Invoices to ${day(`${b.files_to}T18:00:00Z`)}.` : "No invoices yet."}${b.stale ? " A file is due." : ""}` : b.broken ? "" : "Its agent has not run yet.") + (b.broken ? `${b.at ? " " : ""}Its run on ${day(b.broken)} failed${b.at ? ", so this is from before it" : ""}.` : "");
  const panel = (b) => card(b.business, quiet(esc(ran(b))) + (b.lists.length ? `<ul class="hq-list">${b.lists.map(line).join("")}</ul>` : b.at ? quiet("No lists kept yet.") : ""));
  const off = a.held + a.recalled;
  return head("Argo", "What each business is running, and whether every list they keep still works.")
    + figures([{ k: "Lists this release broke", v: off, said: off ? `${a.held} held, ${a.recalled} showing the earlier version` : a.broken ? "none on the runs that finished" : "every kept list works as it was kept" },
      { k: "Gone silent", v: a.silent, said: "businesses whose agent has not reported in two days" },
      ...(a.broken ? [{ k: "Runs failed", v: a.broken, said: "businesses whose last run failed" }] : [])])
    + card("Releases running", list(a.releases, "Each business shows here after its agent's first run.", (r) => `<li><span>${esc(r.release)}</span><span class="hq-v">${r.businesses} business${r.businesses === 1 ? "" : "es"}</span></li>`))
    + a.businesses.map(panel).join("");
}

/** The activity log: every action across all clients, newest first, searchable. */
export function activityRoom(log) {
  const rows = (log?.rows ?? []).map((r) => `<li><span class="hq-at">${esc(day(r.at))} ${esc(time(r.at))}</span><span>${r.client ? `${clientLink(r.client, r.name)} ` : ""}${esc(r.line)}</span></li>`).join("");
  const said = !log ? "Reading the log." : log.total > log.rows.length ? `The newest ${log.rows.length} of ${log.total}.` : `${log.total} in the last 30 days.`;
  return head("Every action", said)
    + `<form class="hq-find" data-log-search role="search"><label class="sr-only" for="log-q">Search</label>`
    + `<input id="log-q" class="hq-search" type="search" name="q" placeholder="A client, an action, MCP" value="${esc(log?.q ?? "")}"><button class="ow-action" type="submit">Search</button></form>`
    + (rows ? card("Newest first", `<ol class="hq-log hq-log-all">${rows}</ol>`) : "");
}

export function adminPage(view, { room = "clients", phone = false, money = null, demos = null, argo = null, log = null, push = null, caller = null, callerUi = {}, teams = null, teamsUi = {}, booked = null, dropped = null } = {}) {
  if (room === "caller") return frame("caller", "caller", callerBody(caller, callerUi), phone);
  if (room === "teams") return frame(room, room, teamsRoom(teams, teamsUi), phone);
  if (room === "money") return frame(room, room, moneyRoom(money), phone);
  if (room === "demos") return frame(room, room, demosRoom(demos, { booked, dropped }), phone);
  if (room === "argo") return frame(room, room, argoRoom(argo), phone);
  if (room === "activity") return frame(room, "clients", activityRoom(log), phone);
  return frame("clients", "clients", clientsRoom(view, push), phone);
}

/** Across the top of a client's own screens while Hagen views them, read-only. */
export function viewingStrip(business) {
  return `<div class="hq-viewing" role="note"><span>Viewing as ${esc(business)}</span><a href="#" data-admin-home>Back to all clients</a></div>`;
}
