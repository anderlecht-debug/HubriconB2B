/**
 * The private page's markup, a pure function of lib/admin.js's view: Hagen's own page at /admin, in the owner app's
 * workspace look (assets/owner.css) with its few parts of its own in assets/admin.css. The browser
 * (assets/admin-app.js) and the still frames (scripts/admin-still.mjs) draw the same thing.
 *
 *   adminPage(view, { room, phone, today, calls, money, demos, argo, check, log, push, caller, callerUi, practice, teams, teamsUi, booked, dropped })
 *     -> the page; room is "today" (the default), "teams" (Team), "calls", "demos", "clients", "money", "argo" or
 *     "activity", each drawn from its own view (lib/today_room.js, lib/team_data.js drawn by lib/team_page.js,
 *     lib/calls_room.js, lib/admin_rooms.js, lib/admin.js), or the calling screen inside Calls: "caller", for real
 *     (lib/caller_data.js), or "practice" (lib/practice.js), both drawn by lib/caller_page.js;
 *     check is Argo's look at what is live now (lib/argo_live.js), and the browser's own at the public pages;
 *     push is this device's alerts (pushPanel), drawn at the foot of the alerts once the browser has said;
 *     booked or dropped is one Meet or one dropped file, opened from an alert or from the demos
 *   pushPanel(state)                   -> this device's alerts, on or off
 *   viewingStrip(business)             -> the strip across a client's own screens, with the way back
 */
import { systemLine } from "./icons.js";
import { MARK } from "./owner_page.js";
import { callsRoom } from "./calls_room.js";
import { SIGNED_IN, closersCard, joinCall, roomAsk, whoRuns } from "./closers_page.js";
import { PEOPLE } from "./practice.js";
import { rehearseLink } from "./rehearse.js";
import { teamsRoom } from "./team_page.js";
import { todayRoom } from "./today_room.js";
import { TRADES } from "./trades.js";
import { bookedPanel, callerBody, droppedPanel } from "./caller_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** In the order the business runs: the day, who calls, the calls, the demos they book, the clients those become, the money. */
export const ADMIN_ROOMS = [{ key: "today", name: "Today" }, { key: "teams", name: "Team" }, { key: "calls", name: "Calls" }, { key: "demos", name: "Demos" }, { key: "clients", name: "Clients" }, { key: "money", name: "Money" }, { key: "argo", name: "Argo" }];
/** Past this many clients, their table gains a search field. */
export const SEARCH_PAST = 20;

/** The bar: the mark and the name, the rooms (along the foot on a phone), and signing out behind the initial. */
function bar(here) {
  const rooms = ADMIN_ROOMS.map((r) => `<a class="ow-tab${r.key === here ? " is-here" : ""}" href="#${r.key === "today" ? "" : r.key}"${r.key === "today" ? " data-admin-home" : ""}${r.key === here ? ' aria-current="page"' : ""}>${esc(r.name)}</a>`).join("");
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
const table = (cols, rows, cls = "") => `<div class="ws-scroll${cls ? " tm-scroll" : ""}"><table class="ws-table${cls ? ` ${cls}` : ""}"><thead><tr>${cols.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
const chip = (said, kind) => `<span class="ws-state is-${kind}">${esc(said)}</span>`;

// ── Clients ──
function clients(view) {
  const stands = (c) => (c.paused ? chip(`Paused until ${day(c.pausedUntil)}`, "quiet") : c.stage === "paying" ? chip("Paying", "good") : c.stage === "card" ? chip("Signed", "plain") : chip("Set up", "quiet"));
  const rows = view.clients.map((c) => `<tr data-client="${esc(c.id)}"><th scope="row">${clientLink(c.id, c.name)}</th><td>${stands(c)}</td><td>${esc(day(c.joined))}</td><td>${c.files.due ? `<b>${esc(c.files.say)}</b>` : esc(c.files.say)}</td></tr>`);
  const search = rows.length > SEARCH_PAST ? `<input class="hq-search" type="search" placeholder="Find a client" aria-label="Find a client" data-client-search>` : "";
  const work = view.work ? `<p class="hq-foot">${view.work.map((r) => `${esc(r.k)}: <b>${esc(r.v)}</b>`).join(" · ")}, this month.</p>` : "";
  return card("Clients", rows.length ? table(["Client", "Status", "Since", "Files"], rows) + work : `<div class="hq-b">${quiet("When a closer's pay link is paid, the client shows here by itself. Open one and you see the screens they see, their files and whether anything needs a look.")}<a class="ow-save" href="#demos">See the demos</a></div>`, { side: search, flush: true });
}

function alerts(view, push, label = "Alerts") {
  const rows = view.alerts.map((a) => `<li class="hq-alert"><p>${esc(a.say)}</p>`
    + (a.fix ? `<a class="hq-fix" href="${a.client ? `#client=${encodeURIComponent(a.client)}` : esc(a.href ?? "#")}">${esc(a.fix)}</a>` : "") + `</li>`).join("");
  return card(label, (rows ? `<ul class="hq-alerts">${rows}</ul>` : quiet("Nothing needs you."))
    + (push === null ? "" : `<div class="hq-push" data-push${push ? "" : " hidden"}>${push ? pushPanel(push) : ""}</div>`), { attr: " data-alerts" });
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

function activity(view) {
  const rows = view.activity.map((a) => `<li><span class="hq-at">${esc(time(a.at))}</span><span>${clientLink(a.client, a.name)} ${esc(a.line)}</span></li>`).join("");
  return card("Activity", (rows ? `<ol class="hq-log">${rows}</ol>` : quiet("What Hubris does for each client shows here.")) + `<a class="hq-more" href="#activity">Every action</a>`, { attr: " data-activity" });
}

function clientsRoom(view) {
  if (!view) return head("Clients", "Reading the clients.");
  const n = Object.fromEntries(view.pipeline.map((s) => [s.key, s.count]));
  const look = view.alerts.length ? alerts(view, null, "Needs a look") : "", did = view.activity.length || view.clients.length ? activity(view) : "";
  return head("Clients", view.health)
    + figures([{ k: "Demos booked", v: n.booked, said: "the last 30 days" }, { k: "Demos held", v: n.demoed, said: "not signed yet" }, { k: "Signed", v: n.card, said: "first payment not in yet" }, { k: "Paying", v: n.paying }])
    + (look || did ? `<div class="hq-cols"><div class="hq-main">${clients(view)}</div><aside class="hq-side">${look}${did}</aside></div>` : clients(view));
}

/** Money: MRR, six months billed, exits, failed payments, cost per client. */
export function moneyRoom(m) {
  if (!m) return head("Money", "Reading the money.");
  const top = Math.max(1, ...m.months.map((x) => x.billedCents));
  const bars = m.months.map((x) => `<li><span class="hq-at">${esc(x.label)}</span><span class="hq-bar"><i style="width:${(x.billedCents / top * 100).toFixed(1)}%"></i></span><span class="hq-bar-v">${esc(x.billed)}</span></li>`).join("");
  const any = m.months.some((x) => x.billedCents) || m.paying;
  return head("Money", any ? "" : "No money has come in yet. The first client's payment starts every figure here.")
    + figures([{ k: "Coming in each month", v: m.mrr, said: `${m.paying} paying` }, { k: `Billed in ${m.months.at(-1)?.label ?? "this month"}`, v: m.months.at(-1)?.billed ?? "$0" }, { k: "In Stripe", v: m.cash ?? "Not read", said: m.cash == null ? "Stripe didn't answer, or has no key here" : "" }])
    + card("Billed", `<ol class="hq-months">${bars}</ol>`)
    + `<div class="hq-two">`
    + card("Pauses and cancellations", list(m.exits, m.paying ? "Every client is on their plan." : "A client who pauses or cancels shows here, with why.", (e) => `<li><span class="hq-at">${esc(day(e.at))}</span><span>${clientLink(e.client, e.name)} ${esc(e.what.toLowerCase())}.${e.said ? ` <q>${esc(e.said)}</q>` : ""}</span></li>`))
    + card("Failed payments", list(m.failed, any ? "Every invoice is paid or inside its week." : "A card that fails shows here, with whose it is.", (f) => `<li><span class="hq-at">${esc(day(f.at))}</span><span>${clientLink(f.client, f.name)} ${esc(f.amount)}: ${esc(f.state.toLowerCase())}.</span></li>`))
    + card("Cost per client this month", list(m.costs, "The first client's costs show here.", (c) => `<li><span>${clientLink(c.client, c.name)}</span><span class="hq-v">${esc(c.cost)}${c.minutes ? ` · ${c.minutes} min` : ""}</span></li>`) + quiet(`${esc(m.rateSaid)}.`))
    + card("AI this month", list(m.ai ?? [], "Each client's AI spend shows here once Hubris builds on your key.", (a) => `<li class="is-${esc(a.state)}"><span>${clientLink(a.client, a.name)}</span><span class="hq-v">${esc(a.said)}${a.builds ? ` · ${a.builds} build${a.builds === 1 ? "" : "s"}` : ""}${a.state === "reached" ? " · limit reached" : a.state === "near" ? " · near the limit" : ""}</span></li>`)
      + (m.aiSaid ? quiet(`${esc(m.aiSaid)}.`) : ""))
    + `</div>`;
}

/** Demos: the ones coming, the last two weeks', and what buyers said. One Meet or one dropped file opens over it. */
const DEMO_STATE = { held: ["Held", "good"], missed: ["They didn't come", "bad"], cancelled: ["Cancelled", "quiet"] };
/** The demo, tried without a prospect (lib/rehearse.js): filled in and ready, so one press opens it. */
function rehearse({ rehearsal = {}, copied = "" } = {}) {
  const p = PEOPLE[0], v = { business: p.business, first: p.owner_first, city: p.city, trade: p.trade, file: true, ...rehearsal }, link = rehearseLink(v);
  const text = (name, label, max) => `<label>${label}<input name="${name}" maxlength="${max}" autocomplete="off" value="${esc(v[name])}"></label>`;
  return card("Rehearse the demo", quiet("The real demo and the presenter's window, for a business you make up. It says Practice on both, and nothing is saved.")
    + `<form class="hq-rehearse" data-rehearse-form>${text("business", "Business", 80)}${text("first", "Owner's first name", 40)}${text("city", "City", 40)}`
    + `<label>What they make or sell<select name="trade">${Object.entries(TRADES).map(([k, x]) => `<option value="${esc(k)}"${k === v.trade ? " selected" : ""}>${esc(x.label[0].toUpperCase() + x.label.slice(1))}</option>`).join("")}</select></label>`
    + `<label class="tm-state"><input type="checkbox" name="file"${v.file ? " checked" : ""}> As if they'd sent their invoices first</label></form>`
    + `<div class="hq-acts"><a class="ow-action" href="${esc(link)}" target="_blank" rel="noopener" data-rehearse-demo>Open the demo</a><a class="ow-save" href="${esc(link)}#presenter" target="_blank" rel="noopener" data-rehearse-presenter>Open the presenter</a><button type="button" class="ow-save" data-copy-rehearsal>Copy the link for a closer</button></div>`
    + quiet("Put the two windows side by side: an arrow key in either moves both. The presenter has the words to say, what owners push back with and the pay link.") + `<p class="hq-quiet" role="status" aria-live="polite" data-rehearse-said>${esc(copied)}</p>`, { attr: " data-rehearse" });
}
export function demosRoom(d, { booked = null, dropped = null, ui = {} } = {}) {
  const signedIn = `<p class="hq-foot">${esc(SIGNED_IN)}</p>`;
  if (booked || dropped) return `<p class="hq-back"><a href="#demos">All demos</a></p>${booked ? roomAsk(booked.noRoom ? [{ business: booked.meet.business, at: booked.meet.startsAt, tz: booked.meet.tz }] : [], { said: ui.roomSaid }) + (booked.room ? card("The video call", `<div class="hq-acts">${joinCall(booked.room)}</div>${quiet(esc(SIGNED_IN))}`) : "") : ""}<section class="ws-card hq-one">${booked ? bookedPanel(booked) : droppedPanel(dropped)}</section>`;
  if (!d) return head("Demos", "Reading the demos.");
  const open = (m) => `<th scope="row"><a href="#meet=${encodeURIComponent(m.id)}">${esc(m.business)}</a>${m.first ? ` <span class="hq-quiet">${esc(m.first)}</span>` : ""}</th>`;
  const from = (m) => esc(m.by ? `${m.by}'s call` : m.from);
  const coming = d.coming.map((m) => `<tr>${open(m)}<td>${esc(when(m.at, m.tz))}${m.state === "held" ? ` ${chip("Answers saved", "good")}` : ""}</td><td>${m.noRoom ? chip("No room yet", "bad") : joinCall(m.room)}</td><td>${esc(m.city ?? "")}</td><td>${from(m)}</td>${d.closers ? `<td>${whoRuns(m, d.closers)}</td>` : ""}</tr>`);
  const past = d.past.map((m) => `<tr>${open(m)}<td>${chip(...(DEMO_STATE[m.state] ?? ["Not marked", "plain"]))}</td><td>${esc(when(m.at, m.tz))}</td><td>${from(m)}</td>${d.closers ? `<td>${esc(m.closer ?? "Not given")}</td>` : ""}</tr>`);
  const ran = d.closers ? ["Closer"] : [], team = d.closers ? closersCard(d.closers, { said: ui.closersSaid }) : "";
  return head("Demos", !d.coming.length ? "No demo is booked yet. Rehearse one below, start to finish." : `${d.coming.length === 1 ? "One demo is" : `${d.coming.length} demos are`} booked. Open one for the invite, the text to send and the demo itself.`)
    + roomAsk(d.coming.filter((m) => m.noRoom), { said: ui.roomSaid })
    + (d.coming.length ? "" : rehearse(ui))
    + card("Coming up", coming.length ? table(["Business", "When, in their time", "Video call", "City", "Booked from", ...ran], coming, "cp-table") + (d.coming.some((m) => m.room) ? signedIn : "") : `<div class="hq-b">${quiet("A demo booked on a call or on the site shows here, with the invite, the text to send and the demo filled in for them. After it, what they said shows here too.")}</div>`, { flush: true, attr: " data-coming" })
    + team
    + (past.length ? card("The last two weeks", table(["Business", "What happened", "When", "Booked from", ...ran], past), { flush: true, attr: " data-past" }) : "")
    + (d.coming.length ? rehearse(ui) : "")
    + (!d.discovery.length && !d.objections.length ? "" : `<div class="hq-two">`
    + card("What they said on demos", list(d.discovery, "Each demo's answers show here, in the buyer's words.", (x) => `<li><span class="hq-at">${esc(day(x.at))}</span><span><b>${esc(x.who)}</b>. ${esc(x.question)} <q>${esc(x.answer)}</q></span></li>`))
    + card("Objections on calls", list(d.objections, "Objections logged on calls show here, word for word.", (o) => `<li><span class="hq-at">${esc(day(o.at))}</span><span><b>${esc(o.who)}</b> <q>${esc(o.said)}</q></span></li>`))
    + `</div>`);
}

/** Argo: every business's release, its files, and each kept list's state on them (lib/admin_rooms.js argoView). */
const ARGO_STATE = { held: "held", recalled: "showing its earlier version", needs: "waits for", quiet: "nobody today", shows: "shows" };
const SWITCH = { on: ["On", "good"], test: ["Test mode", "bad"], off: ["Off", "quiet"] };
/** What is live right now: the release, everything checked against it, and what is switched on (lib/argo_live.js). */
function liveCard(c) {
  const again = `<button type="button" class="ow-save" data-check-now${c?.running ? " disabled" : ""}>${c?.running ? "Checking" : "Check again"}</button>`;
  if (!c?.checks) return card("Live right now", c?.say ? quiet(esc(c.say)) : quiet("Checking what's live. This takes a few seconds."), { side: c?.say ? again : "", attr: " data-live" });
  const bad = c.checks.filter((x) => !x.ok).length, waiting = c.running ? " Still opening the pages." : "";
  const rows = c.checks.map((x) => `<li class="${x.ok ? "is-ok" : "is-broke"}"><span>${chip(x.ok ? "Works" : "Broken", x.ok ? "good" : "bad")}</span><span><b>${esc(x.name)}</b> ${esc(x.said)}</span></li>`).join("");
  return card("Live right now", `<p><b>${bad ? `${bad} of ${c.checks.length} checks failed.` : `All ${c.checks.length} checks pass.`}</b>${waiting} Checked at ${esc(time(c.at))}.</p>`
    + quiet(c.release.id === "local" ? "This is a copy on a computer, not a release." : `Release ${esc(c.release.id)}${c.release.what ? `: ${esc(c.release.what)}` : ""}`)
    + `<ul class="hq-checks">${rows}</ul>` + quiet("The first five run the live product on a small made-up business whose right answers we know."), { side: again, attr: " data-live" });
}
const switches = (c) => (c?.switches ? card("What's switched on", `<ul class="hq-checks">${c.switches.map((x) => `<li><span>${chip(...SWITCH[x.state])}</span><span><b>${esc(x.name)}</b> ${esc(x.said)}</span></li>`).join("")}</ul>`, { attr: " data-switches" }) : "");

export function argoRoom(a, check = null) {
  if (!a) return head("Argo", "Reading each business's last run.");
  const state = (l) => `${ARGO_STATE[l.state] ?? l.state}${l.state === "shows" ? ` ${l.total}` : ""}${l.why ? `${l.state === "needs" ? " " : ": "}${l.why}` : ""}`;
  const line = (l) => `<li class="is-${esc(l.state)}"><span>${esc(l.name)}</span><span class="hq-v">${esc(state(l))}</span></li>`;
  const ran = (b) => (b.at ? `${b.silent ? `No word since ${day(b.at)}` : `Checked ${day(b.at)}`}, on release ${b.release}. ${b.files_to ? `Invoices to ${day(`${b.files_to}T18:00:00Z`)}.` : "No invoices yet."}${b.stale ? " A file is due." : ""}` : b.broken ? "" : "Its agent has not run yet.") + (b.broken ? `${b.at ? " " : ""}Its run on ${day(b.broken)} failed${b.at ? ", so this is from before it" : ""}.` : "");
  const stands = (b) => (b.broken || b.held ? chip("Needs a look", "bad") : b.recalled || b.silent || b.stale ? chip("Watch", "plain") : b.at ? chip("Working", "good") : chip("Waiting", "quiet"));
  const month = (b) => (b.history?.length ? `<details class="tm-more"><summary>What changed in 30 days</summary><ol class="hq-log">${b.history.map((h) => `<li><span class="hq-at">${esc(day(h.at))}</span><span>${esc(h.said)}</span></li>`).join("")}</ol></details>` : "");
  const panel = (b) => card(b.business, quiet(esc(ran(b))) + (b.lists.length ? `<ul class="hq-list">${b.lists.map(line).join("")}</ul>` : b.at ? quiet("No lists kept yet.") : "") + month(b) + `<a class="hq-more" href="#client=${encodeURIComponent(b.id)}">Open their screens</a>`, { side: stands(b) });
  const off = a.held + a.recalled;
  return systemLine("argo") + head("Argo", "What is live, whether it works, and what each business is running.")
    + `<div class="hq-two"><div>${liveCard(check)}</div><div>${switches(check)}</div></div>`
    + (a.businesses.length ? figures([{ k: "Lists this release broke", v: off, said: off ? `${a.held} held, ${a.recalled} showing the earlier version` : a.broken ? "none on the runs that finished" : "every kept list works as it was kept" },
      { k: "Gone silent", v: a.silent, said: "businesses whose agent has not reported in two days" },
      ...(a.broken ? [{ k: "Runs failed", v: a.broken, said: "businesses whose last run failed" }] : [])])
      + card("Releases running", list(a.releases, "Each business shows here after its agent's first run.", (r) => `<li><span>${esc(r.release)}</span><span class="hq-v">${r.businesses} business${r.businesses === 1 ? "" : "es"}</span></li>`))
      + a.businesses.map(panel).join("")
    : card("Each business", quiet("Each client shows here from their first file: the release they're on, whether every tool built for them still works on their own files, and what changed.")));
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

export function adminPage(view, { room = "today", phone = false, today = null, calls = null, money = null, demos = null, demosUi = {}, argo = null, check = null, log = null, push = null, caller = null, callerUi = {}, practice = null, teams = null, teamsUi = {}, booked = null, dropped = null } = {}) {
  if (room === "caller" || room === "practice") return frame("caller", "calls", callerBody(room === "caller" ? caller : practice, callerUi), phone);
  if (room === "teams") return frame(room, room, teamsRoom(teams, teamsUi), phone);
  if (room === "calls") return frame(room, room, callsRoom(calls), phone);
  if (room === "clients") return frame(room, room, clientsRoom(view), phone);
  if (room === "money") return frame(room, room, moneyRoom(money), phone);
  if (room === "demos") return frame(room, room, demosRoom(demos, { booked, dropped, ui: demosUi }), phone);
  if (room === "argo") return frame(room, room, argoRoom(argo, check), phone);
  if (room === "activity") return frame(room, "clients", activityRoom(log), phone);
  return frame("today", "today", todayRoom(today, today ? { roomSaid: demosUi.roomSaid, alerts: alerts(today, push ?? undefined), activity: today.activity.length ? activity(today) : "" } : {}), phone);
}

/** Across the top of a client's own screens while Hagen views them, read-only. */
export function viewingStrip(business) {
  return `<div class="hq-viewing" role="note"><span>Viewing as ${esc(business)}</span><a href="#clients">Back to all clients</a></div>`;
}
