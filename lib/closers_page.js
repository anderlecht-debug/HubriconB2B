/**
 * The closers' markup, pure functions of lib/closers.js's views, on the call teams' parts (assets/team.css): the browser
 * (assets/team-app.js for a closer, assets/admin-app.js for Hagen) and the tests draw the same thing.
 *
 *   closerPage(view, { here, said, roomSaid })   -> a closer's page: their demos to come, each with what the caller wrote down
 *   closersCard(closers, { said, sure })    -> the Demos room's closers: their links, and the form that adds one
 *   whoRuns(meet, closers)                  -> the picker beside a booked demo
 *   roomAsk(demos, { said })                -> Hagen's: the demos with no video room yet and the box to paste a link in; "" with none
 *   joinCall(room), SIGNED_IN               -> the way into a demo's room, and what it takes to let the owner in
 */
import { MARK } from "./owner_page.js";
import { shownPhone, telHref } from "./phone.js";
import { PEOPLE } from "./practice.js";
import { rehearseLink } from "./rehearse.js";

export const MAX_CLOSERS = 40;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (n) => Number(n ?? 0).toLocaleString("en-US");
const quiet = (s) => `<p class="hq-quiet">${s}</p>`;
const card = (label, body, { flush = false, attr = "" } = {}) => `<section class="ws-card"${attr}><div class="ws-card-h"><h2 class="ws-label">${esc(label)}</h2></div>${flush ? body : `<div class="hq-b">${body}</div>`}</section>`;
const fmt = (at, tz, o) => new Intl.DateTimeFormat("en-US", { ...(tz ? { timeZone: tz } : {}), ...o }).format(new Date(at));
const when = (at, tz) => fmt(at, tz, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
const mine = (at, tz) => fmt(at, tz, { weekday: "short", hour: "numeric", minute: "2-digit" });

/** Google lets a room's own account admit people, so whoever runs the demo must be that account. */
export const SIGNED_IN = "To let the owner in, be signed in to the Google account that made the link.";
export const joinCall = (room) => (room ? `<a class="ow-save" href="${esc(room)}" target="_blank" rel="noopener" data-join-call>Join the call</a>` : "");
const ROOMS_NAMED = 6;
export function roomAsk(demos, { said = "" } = {}) {
  if (!demos.length) return said ? `<p class="tm-said" role="status" data-room-ask-said>${esc(said)}</p>` : "";
  const one = demos.length === 1, more = demos.length - ROOMS_NAMED;
  return card("No room for the video call", `<p class="cp-ask"><b>${one ? "This owner can't get into their call yet." : `These ${num(demos.length)} owners can't get into their calls yet.`}</b> Paste a Google Meet link and they can, at once.</p>`
    + `<ul class="hq-list">${demos.slice(0, ROOMS_NAMED).map((m) => `<li><span>${esc(m.business)}</span><span class="hq-v">${esc(when(m.at, m.tz))}</span></li>`).join("")}${more > 0 ? `<li><span>And ${num(more)} more</span></li>` : ""}</ul>`
    + `<p class="cp-ask">To get one: open <a href="https://meet.google.com/" target="_blank" rel="noopener">Google Meet</a>, press <b>New meeting</b>, then <b>Create a meeting for later</b>, and copy the link it shows.</p>`
    + `<form class="tm-row" data-room-ask-form><label class="sr-only" for="cp-ask">Your Google Meet link</label><input id="cp-ask" class="hq-search" name="link" inputmode="url" maxlength="300" autocomplete="off" placeholder="https://meet.google.com/abc-defg-hij" required><button class="ow-action" type="submit">Save</button></form>`
    + `<p class="hq-quiet" role="status" aria-live="polite" data-room-ask-said>${esc(said)}</p>`
    + quiet("It's kept for every demo from now on, those already booked too. A closer who adds their own link uses that one."), { attr: " data-room-ask" });
}

const STATE = { held: ["Answers saved", "good"], missed: ["They didn't come", "bad"], cancelled: ["Cancelled", "quiet"] };
const open = (m) => `<a class="ow-action" href="/demo?meet=${esc(m.id)}" target="_blank" rel="noopener" data-open-demo>Open the demo</a><a class="ow-save" href="/demo?meet=${esc(m.id)}#presenter" target="_blank" rel="noopener" data-open-presenter>Open the presenter</a>`;

/** here: the closer's own time zone; the browser's where it is not given. */
export function closerPage(view, { here = undefined, said = "", roomSaid = "" } = {}) {
  const v = { ...view, roomSaid };
  const meet = (m) => {
    const theirs = when(m.at, m.tz), yours = mine(m.at, here);
    const file = m.file ? `They sent their invoices: ${[m.file.customers != null && `${num(m.file.customers)} customers`, m.file.items != null && `${num(m.file.items)} items`].filter(Boolean).join(" and ") || "their own figures"} are on the demo.` : "";
    return `<section class="ws-card cp-demo" data-demo-of="${esc(m.id)}"><div class="hq-b"><div class="tm-biz"><h2>${esc(m.business)}</h2><p>${[m.first, m.city].filter(Boolean).map(esc).join(", ")}</p></div>`
      + `<p><b>${esc(theirs)}</b>${mine(m.at, m.tz) === yours ? "" : `, ${esc(yours)} where you are`}</p>`
      + (m.state === "held" ? quiet("The answers you saved are kept. If they say more, press Save the answers again.") : "")
      + (file ? quiet(esc(file)) : "")
      + (m.note ? `<div class="tm-notes"><p class="hq-quiet">What ${esc(m.by ?? "the caller")} wrote down</p><p class="cp-note">${esc(m.note)}</p></div>` : quiet(m.from === "site" ? "They booked it on the site. What they asked for is in the presenter." : `Booked ${m.by ? `by ${esc(m.by)}` : "on a call"}, with no note.`))
      + `<div class="hq-acts">${open(m)}${joinCall(m.link)}${telHref(m.phone) ? `<a class="hq-more" href="${esc(telHref(m.phone))}">If they don't join: ${esc(shownPhone(m.phone))}</a>` : ""}</div>${m.link ? quiet(SIGNED_IN) : ""}</div></section>`;
  };
  const past = v.past.map((m) => `<tr><th scope="row">${esc(m.business)}</th><td><span class="ws-state is-${(STATE[m.state] ?? ["", "plain"])[1]}">${esc((STATE[m.state] ?? ["Nothing saved"])[0])}</span></td><td>${esc(when(m.at, m.tz))}</td><td class="tm-does">${m.state == null ? `<a href="/demo?meet=${esc(m.id)}#presenter" target="_blank" rel="noopener">Open the presenter</a>` : ""}</td></tr>`);
  const n = v.coming.length, p = PEOPLE[0], practice = rehearseLink({ business: p.business, first: p.owner_first, city: p.city, trade: p.trade, file: true });
  return `<div class="ow ow-app hq tm"><header class="ow-top tm-top"><div class="ow-hub"><span class="ow-pulse ow-ring" aria-hidden="true">${MARK}</span><div class="ow-hub-w"><p class="ow-business">Hubricon</p></div></div><p class="tm-who">${esc(v.name)}</p></header><main class="ow-main">`
    + `<header class="ow-head"><h1 class="ow-greeting">Your demos</h1><p class="ow-line">${n ? `${n === 1 ? "One demo is" : `${num(n)} demos are`} yours to run. This page and its link stay the same, and a new demo shows here by itself.` : "None is yours yet. When one is, it shows here by itself, on this same link."}</p></header>`
    + `<p class="tm-said" role="status" aria-live="polite" data-said>${esc(said)}</p>`
    + (v.room ? "" : room(v))
    + v.coming.map(meet).join("")
    + (past.length ? card("The last two weeks", `<div class="ws-scroll tm-scroll"><table class="ws-table cp-table"><thead><tr><th scope="col">Business</th><th scope="col">What happened</th><th scope="col">When</th><th scope="col"></th></tr></thead><tbody>${past.join("")}</tbody></table></div>`, { flush: true, attr: " data-past" }) : "")
    + card("Rehearse", quiet("The same demo and presenter, for a business that's made up. Nothing is saved. On a real one, share the demo's window and keep the presenter where only you see it.")
      + `<div class="hq-acts"><a class="ow-save" href="${esc(practice)}" target="_blank" rel="noopener">Rehearse the demo</a><a class="ow-save" href="${esc(practice)}#presenter" target="_blank" rel="noopener">Open its presenter</a></div>`)
    + (v.room ? room(v) : "")
    + `</main></div>`;
}

/** A closer's own Meet link: asked for first until there is one, then kept at the foot. */
function room(v) {
  return card("Your Google Meet link", quiet(v.room ? "Every demo that's yours is held in this room. The owner's link leads here by itself." : "Add your own before your first demo, so two demos at the same hour are never in one call and you can let the owner in yourself. In Google Meet, press New meeting, then Create a meeting for later, and paste the link here.")
    + `<form class="tm-row" data-room-form><label class="sr-only" for="cp-room">Your Google Meet link</label><input id="cp-room" class="hq-search" name="room" inputmode="url" maxlength="120" autocomplete="off" placeholder="https://meet.google.com/abc-defg-hij" value="${esc(v.room ?? "")}" required><button class="ow-save" type="submit">Save</button></form><p class="hq-quiet" role="status" aria-live="polite" data-room-said>${esc(v.roomSaid ?? "")}</p>`, { attr: " data-room" });
}

export function whoRuns(m, closers) {
  return `<select class="cp-who" data-give="${esc(m.id)}" aria-label="Who runs ${esc(m.business)}'s demo"${closers.length ? "" : " disabled"}><option value="">${closers.length ? "Nobody yet" : "Add a closer below"}</option>`
    + closers.map((c) => `<option value="${esc(c.id)}"${c.id === m.closerId ? " selected" : ""}>${esc(c.name)}</option>`).join("") + `</select>`;
}

export function closersCard(closers, { said = "" } = {}) {
  const rows = closers.map((c) => `<tr data-closer="${esc(c.id)}"><th scope="row">${esc(c.name)}</th><td>${c.coming ? `${num(c.coming)} coming up` : "None yet"}${c.room ? "" : `<span class="hq-quiet">, no Meet link of their own yet</span>`}</td>`
    + `<td class="tm-does"><button type="button" class="ow-action" data-copy-closer>Copy link</button><button type="button" class="tm-off" data-closer-new aria-label="Give ${esc(c.name)} a new link">New link</button><button type="button" class="tm-off" data-closer-off aria-label="Take ${esc(c.name)} off">Remove</button></td></tr>`);
  return card("Closers", (rows.length ? `<div class="ws-scroll tm-scroll"><table class="ws-table cp-table"><thead><tr><th scope="col">Name</th><th scope="col">Demos</th><th scope="col"></th></tr></thead><tbody>${rows.join("")}</tbody></table></div>` : "")
    + `<div class="hq-b">${quiet("A closer's link opens the demos you give them and nothing else, with no sign-in. Send it once: new demos show on it by themselves.")}`
    + `<form class="tm-row" data-closers-form><label class="sr-only" for="cp-names">A closer's name</label><input id="cp-names" class="hq-search" name="names" maxlength="600" autocomplete="off" placeholder="${rows.length ? "Another name" : "Their name"}" required><button class="ow-save" type="submit">Add closer</button></form>`
    + `<p class="hq-quiet" role="status" aria-live="polite" data-closers-said>${esc(said)}</p></div>`, { flush: true, attr: " data-closers" });
}
