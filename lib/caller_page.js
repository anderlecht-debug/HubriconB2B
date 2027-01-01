/**
 * The calls room's markup, a pure function of lib/caller_data.js's
 * state and what the browser holds for the call in progress (assets/admin-app.js). A tool to glance at
 * mid-call: who they are, the flow, what they push back with, and the outcomes across the bottom.
 *
 *   callerBody(state, ui) -> the room's body. ui:
 *     step       0 to 4, the flow's current step (lib/caller.js FLOW, drawn by lib/flow_page.js)
 *     view       "flow" | "objection" | "thrown" | "settings" | a side view (lib/flow_page.js SIDES)
 *     words      { [step]: this person's own words }, kept in the browser (lib/flow_words.js); kept: false when they could not be
 *     now        the time, for the clock where the lead is
 *     objection  the open objection's key
 *     hit        the objections pressed on this call
 *     okToText   the consent tick
 *     panel      null | "callback" | "referral" | "dnc" | "newObjection" | "meet": what the bottom asks next
 *     times      the two Meet times to offer (lib/meet.js meetTimes), when panel is "meet"
 *     booked     what Meet booked produced (task 9c): the invite, the message and the demo, shown until Enter;
 *                from the site (task 10a) with the range Hubris found in their file and their two answers
 *     timer      { label, mode: "idle" | "on" | "off", block }
 *     search     the objections' quick search
 *     said       a line from the last save
 *   state.practice (lib/practice.js) draws the same screen on an invented owner: no number to dial, nothing saved, and an
 *                                    objection thrown on request (view "thrown": what they say, the answer on a tap)
 *   KEYS       every shortcut, for the browser and the tests
 */
import { DNC, OUTCOMES, PER_DAY } from "./caller.js";
import { SIDES, flowBar, flowPanel, pointsOf, sidePanel } from "./flow_page.js";
import { timeSaid } from "./meet.js";
import { rehearseLink } from "./rehearse.js";
import { TRADES } from "./trades.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// a dollar figure is the one thing in blue
const words = (s) => esc(s).replace(/\$[0-9](?:[0-9,]*[0-9])?(?:\.[0-9]+)?/g, (m) => `<span class="ow-money">${m}</span>`);

export const KEYS = {
  call: "Enter", next: [" ", "ArrowRight", "ArrowDown"], back: ["ArrowLeft", "ArrowUp"], escape: "Escape",
  search: "/", newObjection: "+", okToText: "x", voicemail: "v", calledBack: "r", gatekeeper: "p",
};

const kbd = (k) => `<kbd>${esc(k === " " ? "Space" : k)}</kbd>`;

function strip(state, ui) {
  const t = state.today ?? {};
  const cell = (k, v) => `<span class="cl-fig"><span class="cl-k">${k}</span> ${esc(v)}</span>`;
  if (state.practice) {
    return `<header class="cl-strip is-practice"><span class="cl-tagged">PRACTICE</span><span class="cl-strip-say">Nobody is called and nothing is saved.</span>`
      + cell("CALLS", t.dials ?? 0) + cell("PICKUPS", t.pickups ?? 0) + cell("CONVERSATIONS", t.conversations ?? 0) + cell("DEMOS", t.meets ?? 0) + `<a class="cl-link" href="#calls">End practice</a></header>`;
  }
  const timer = ui.timer ?? { label: "50:00", mode: "idle" };
  const buffer = state.bufferDays == null ? "" : cell("BUFFER", `${state.bufferDays} ${state.bufferDays === 1 ? "day" : "days"}${state.bufferDays < 5 ? ": under five" : ""}`);
  return `<header class="cl-strip">`
    + `<button type="button" class="cl-timer is-${esc(timer.mode)}" data-timer aria-label="Block timer">${esc(timer.label)}</button>`
    + `<span class="cl-k" data-timer-say>${timer.mode === "off" ? "BREAK" : timer.block ? `BLOCK ${timer.block}` : "START A BLOCK"}</span>`
    + cell("TODAY", t.ofDay ?? `0 of ${PER_DAY}`) + cell("DIALS", t.dials ?? 0) + cell("PICKUPS", t.pickups ?? 0) + cell("CONVERSATIONS", t.conversations ?? 0) + cell("MEETS", t.meets ?? 0)
    + buffer + `<a class="cl-link" href="#calls">All calls</a>` + `<button type="button" class="cl-link" data-caller-settings>Settings</button></header>`;
}

const OUTCOME_SAID = { no_answer: "No answer", voicemail: "Voicemail left", wrong_number: "Wrong number", not_interested: "Not interested", callback: "Callback", meet_booked: "Meet booked", dnc: "Do not call" };
const day = (iso, tz) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: tz || "America/Chicago" }).format(new Date(iso));

function leadColumn(lead, ui, practice = false) {
  const row = (k, v) => (v ? `<div class="cl-row"><p class="cl-k">${k}</p><p>${esc(v)}</p></div>` : "");
  const past = lead.history.length ? lead.history.map((h) => `${day(h.at, lead.tz)}: ${OUTCOME_SAID[h.outcome] ?? h.outcome}`).join(" · ") : "First call";
  const comp = lead.competitor ? `${lead.competitor}${lead.competitorFact ? `: ${lead.competitorFact}` : ""}` : null;
  return `<aside class="cl-lead" data-lead="${esc(lead.id)}">`
    + (lead.isCallback ? `<p class="cl-k cl-tag">CALLBACK</p>` : "")
    + `<h1 class="cl-first">${esc(lead.first ?? lead.business)}</h1>`
    + `<p class="cl-biz">${esc(lead.first ? lead.business : lead.owner ?? "Ask for the owner")}${lead.city ? `, ${esc(lead.city)}` : ""}</p>`
    + (lead.sells ? `<p class="cl-sells">${esc(lead.sells)}</p>` : "") + `<p class="cl-sells">It's ${esc(thereNow(lead.tz, ui.now ?? new Date()))} there.</p>`
    + `<div class="cl-dial"><p class="cl-phone">${esc(lead.phone)}</p>`
    + (lead.tel ? `<a class="btn cl-call" href="${esc(lead.tel)}" data-call>Call ${kbd("Enter")}</a>` : "")
    + (lead.qr ? `<span class="cl-qr">${lead.qr}</span>` : "") + (practice ? `<p class="cl-act cl-small">Made up. Run the flow out loud, or have someone play ${esc(lead.first)}.</p>` : "") + `</div>`
    + row("WHAT THEY MAKE", lead.sells ? null : lead.category) + row("ORDERING APP", lead.app) + row("COMPETITOR", comp) + row("WHY THIS LEAD", lead.why) + (practice ? "" : row("PAST CALLS", past))
    + (lead.notes ? row(practice ? "HOW THEY ARE" : "NOTES", lead.notes.split("\n").slice(-2).join(" · ")) : "")
    + `<label class="cl-k" for="cl-note">NOTE</label><input id="cl-note" class="cl-note" data-note maxlength="300" autocomplete="off" placeholder="One line">`
    + `<label class="cl-text"><input type="checkbox" data-ok-to-text${ui.okToText || lead.okToText ? " checked" : ""}> OK to text ${kbd("x")}</label>`
    + `</aside>`;
}

const thereNow = (tz, now) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz || "America/Chicago" }).format(now);

/** The booking, drawn inside the last step, so it opens where they are already looking. */
function booking(state, ui) {
  if (ui.panel !== "meet") return `<button type="button" class="btn fl-book" data-outcome="meet_booked">Book the demo ${kbd("6")}</button>`;
  const [a, b] = ui.times ?? [];
  return `<form class="cl-ask-inline" data-meet-form data-ask="meet">`
    + (a ? `<button type="submit" class="cl-out" name="at" value="${esc(a.at)}">${kbd("1")} ${esc(a.label)}</button>` : "")
    + (b ? `<button type="submit" class="cl-out" name="at" value="${esc(b.at)}">${kbd("2")} ${esc(b.label)}</button>` : "")
    + `<input type="datetime-local" data-meet-at aria-label="Another time"><button type="submit" class="cl-out" name="at" value="pick">${kbd("3")} At this time</button>`
    + `<input type="email" data-meet-email maxlength="200" autocomplete="off" placeholder="Their email, for the invite">`
    + `<button type="button" class="cl-link" data-cancel>Cancel ${kbd("Esc")}</button></form>`;
}

function centre(state, ui) {
  const lead = state.lead, f = lead.flow, view = ui.view ?? "flow";
  const back = `<button type="button" class="cl-link" data-back>Back to the flow ${kbd("Esc")}</button>`;
  const o = ["objection", "thrown"].includes(view) ? f.objections.find((x) => x.key === ui.objection) : null;
  const bar = flowBar(f, ui.step ?? 0);
  if (o && view === "thrown") {
    return `<article class="cl-script is-objection" data-thrown>${bar}<p class="cl-k">THEY SAY</p><p class="cl-they">${words(o.they)}</p><p class="cl-act">Answer it out loud first.</p>`
      + `<button type="button" class="btn" data-objection="${esc(o.key)}">Show the points ${kbd("Enter")}</button>${back}</article>`;
  }
  if (o) return `<article class="cl-script is-objection">${bar}<p class="cl-k">THEY SAY</p><p class="cl-they">${words(o.they)}</p><p class="fl-careful">${words(f.clarify)}</p>${pointsOf(o.points)}${back}</article>`;
  const side = sidePanel(f, view);
  if (side) return `<article class="cl-script">${bar}${side}${back}</article>`;
  // the objections have a column of their own here
  const keys = { voicemail: "v", calledBack: "r", gatekeeper: "p" };
  const beside = SIDES.filter(([k]) => k !== "pushback").map(([k, name]) => `<button type="button" class="cl-link" data-side="${k}">${esc(name)}${keys[k] ? ` ${kbd(keys[k])}` : ""}</button>`).join("");
  return `<article class="cl-script">${flowPanel(f, { step: ui.panel === "meet" ? f.steps.length - 1 : ui.step ?? 0, words: ui.words, kept: ui.kept, there: thereNow(lead.tz, ui.now ?? new Date()), book: booking(state, ui) })}`
    + `<div class="cl-lines">${beside}</div></article>`;
}

function objections(state, ui) {
  const q = (ui.search ?? "").trim().toLowerCase();
  const list = state.lead.flow.objections.filter((o) => !q || o.they.toLowerCase().includes(q) || o.points.some((t) => t.toLowerCase().includes(q)));
  const hit = new Set(ui.hit ?? []);
  return `<aside class="cl-obj">${state.practice ? `<button type="button" class="btn cl-throw" data-throw>Throw me an objection ${kbd("?")}</button>` : ""}<p class="cl-k">OBJECTIONS</p>`
    + `<input class="cl-search" type="search" data-obj-search placeholder="Search ( / )" value="${esc(ui.search ?? "")}" aria-label="Search the objections">`
    + `<ul class="cl-objs">${list.map((o) => `<li><button type="button" class="cl-objb${ui.objection === o.key && ui.view === "objection" ? " is-open" : ""}${hit.has(o.key) ? " is-hit" : ""}" data-objection="${o.key}">${kbd(o.key)}<span>${esc(o.they)}</span></button></li>`).join("")}</ul>`
    + (ui.panel === "newObjection"
      ? `<form class="cl-ask" data-new-objection-form><label class="cl-k" for="cl-newobj">WHAT THEY SAID, WORD FOR WORD</label><input id="cl-newobj" data-new-objection maxlength="300" autocomplete="off"><button class="btn" type="submit">Log it</button></form>`
      : `<button type="button" class="cl-link" data-new-objection-open>New objection ${kbd("+")}</button>`)
    + `</aside>`;
}

function outcomes(state, ui) {
  if (ui.panel === "callback") {
    return `<footer class="cl-outcomes is-asking" data-ask="callback"><p class="cl-k">CALL BACK WHEN?</p>`
      + `<button type="button" class="cl-out" data-callback="2h">${kbd("1")} In two hours</button>`
      + `<button type="button" class="cl-out" data-callback="tomorrow">${kbd("2")} Tomorrow morning</button>`
      + `<form class="cl-ask-inline" data-callback-form><input type="datetime-local" data-callback-at aria-label="Pick a time"><button class="cl-out" type="submit">${kbd("3")} At this time</button></form>`
      + `<button type="button" class="cl-link" data-cancel>Cancel ${kbd("Esc")}</button></footer>`;
  }
  if (ui.panel === "meet") return `<footer class="cl-outcomes is-asking"><p class="cl-k">Booking ${esc(state.lead.first ?? state.lead.business)}'s demo above</p></footer>`;
  if (ui.panel === "referral") {
    return `<footer class="cl-outcomes is-asking" data-ask="referral"><form class="cl-ask-inline" data-referral-form>`
      + `<label class="cl-say cl-ask-q" for="cl-ref">Ask who else there you should talk to</label>`
      + `<input id="cl-ref" data-referral-name maxlength="80" autocomplete="off" placeholder="Their name">`
      + `<input data-referral-phone maxlength="20" autocomplete="off" placeholder="Their number, if different">`
      + `<button class="cl-out" type="submit">Save and next ${kbd("Enter")}</button></form></footer>`;
  }
  if (ui.panel === "dnc") {
    return `<footer class="cl-outcomes is-asking" data-ask="dnc"><p class="cl-say cl-ask-q">Press ${kbd("0")} again to put ${esc(state.lead.phone)} on the do-not-call list. It is never offered again.</p>`
      + `<button type="button" class="cl-out cl-dnc" data-outcome="dnc">Do not call</button><button type="button" class="cl-link" data-cancel>Cancel ${kbd("Esc")}</button></footer>`;
  }
  return `<footer class="cl-outcomes">${OUTCOMES.map((o) => `<button type="button" class="cl-out" data-outcome="${o.outcome}">${kbd(o.key)} ${esc(o.label)}</button>`).join("")}`
    + `<button type="button" class="cl-out cl-dnc" data-outcome="dnc">${kbd(DNC.key)} ${esc(DNC.label)}</button></footer>`;
}

export function settingsPanel(state, said = "") {
  const s = state.settings ?? {};
  return `<form class="cl-settings" data-settings-form><p class="cl-k">THE CALLER'S SETTINGS</p>`
    + `<label>The number your voicemail leaves<input name="callbackNumber" inputmode="tel" value="${esc(s.callbackNumber ?? "")}" placeholder="(214) 555-0100"></label>`
    + `<label>Your Google Meet link, until the calendar is connected<input name="meetLink" value="${esc(s.meetLink ?? "")}" placeholder="https://meet.google.com/abc-defg-hij"></label>`
    + `<button class="btn" type="submit">Save</button><button type="button" class="cl-link" data-back>Back ${kbd("Esc")}</button>`
    + `<p class="cl-small" role="status" aria-live="polite" data-settings-said>${esc(said)}</p></form>`;
}

/** Whose sample screens the demo shows: the lead's trade's (lib/trades.js), Henderson Supply's when none fits yet. */
const sampleSaid = (trade) => (Object.hasOwn(TRADES, trade ?? "") ? `${esc(TRADES[trade].sample)}'s sample screens, in their trade (${esc(TRADES[trade].label)}),`
  : `${esc(TRADES.food.sample)}'s sample screens`);

/** What Meet booked produced: the invite, the message for Hagen to text, the demo, and the way on. */
/** next: the button that goes on to the next lead, in the calls room only; the demos room has its own way back. */
export function bookedPanel(b, { next = false } = {}) {
  const m = b.meet;
  const when = timeSaid(m.startsAt, m.tz);
  const msg = b.message;
  return `<article class="cl-booked" data-booked><p class="cl-k">MEET BOOKED</p>`
    + `<h1 class="cl-first">${esc(m.first ?? m.business)}, ${esc(when)}</h1><p class="cl-biz">${esc(m.business)}${m.city ? `, ${esc(m.city)}` : ""}. In the pipeline as Booked.</p>`
    + (m.figures ? `<div class="cl-row"><p class="cl-k">THEIR FILE, BEFORE THE CALL</p>`
      + `<p>${m.figures.accounts ?? "Their"} accounts and ${m.figures.map?.item ?? "their"} items in the file they dropped.</p>`
      + (m.source === "site" ? `<p class="cl-small">They said: ${m.accounts ? `${esc(String(m.accounts))} active accounts` : "no account count"}. Tools paid for: ${esc(m.tools ?? "not said")}.</p>` : "") + `</div>` : "")
    + `<div class="cl-row"><p class="cl-k">THE INVITE</p><p>${m.email ? `To ${esc(m.email)}.` : "No email given: the text below carries the link."} Open it in your calendar and save: Google sends it from your account.</p>`
    + `<p><a class="btn" href="${esc(b.invite.google)}" target="_blank" rel="noopener" data-invite>Open in Google Calendar</a> `
    + `<a class="cl-link" href="data:text/calendar;charset=utf-8,${encodeURIComponent(b.invite.ics)}" download="hubricon-meet.ics">The calendar file</a></p></div>`
    + `<div class="cl-row"><p class="cl-k">THE TEXT, FROM YOUR PHONE</p><p class="cl-msg" data-message>${esc(msg.text).replace(/\n/g, "<br>")}</p>`
    + (msg.needsLink ? `<p class="cl-act cl-small">No shared Meet link is set. The link in this text works once you add one in Calls, Settings, or the demo's closer adds their own.</p>` : "")
    + (msg.say ? `<p class="cl-act cl-small">${esc(msg.say)}</p>` : "")
    + (/\?meet=/.test(msg.fileLink ?? "") ? `<p class="cl-small">The file link is this Meet's own: a file dropped on it puts their figures on this demo.</p>` : "")
    + `<p>${msg.sms ? `<a class="btn" href="${esc(msg.sms)}" data-text>Text it</a> ` : ""}<button type="button" class="cl-link" data-copy-message>Copy the text</button></p></div>`
    + `<div class="cl-row"><p class="cl-k">THE DEMO</p><p>${sampleSaid(b.trade)} with ${esc(m.business)}'s name${m.city ? ` and ${esc(m.city)}` : ""} on them`
    + `${m.figures ? ", and the figures from their own file" : /\?meet=/.test(msg.fileLink ?? "") ? ", and the sample's figures until they drop their file on the link" : ", and the sample's figures"}.</p>`
    + `<p><a class="cl-link" href="${esc(b.demo)}" target="_blank" rel="noopener" data-demo>Open the demo</a> · `
    + `<a class="cl-link" href="${esc(`${b.demo}#presenter`)}" target="_blank" rel="noopener" data-present>Open the presenter</a></p>`
    + `<p class="hq-quiet">Share the demo's window on the Meet. Keep the presenter in a window you don't share; the arrow keys move both.</p></div>`
    + (next ? `<button type="button" class="btn" data-booked-next>Next lead ${kbd("Enter")}</button>` : "") + `</article>`;
}


/** A file dropped on /start, from Hagen's alert: what was read, and the follow-up to text. */
export function droppedPanel(d) {
  const msg = d.message;
  return `<article class="cl-booked" data-dropped><p class="cl-k">FILE DROPPED ON /START</p>`
    + `<h1 class="cl-first">${d.accounts != null ? `${esc(String(d.accounts))} accounts` : "Their invoices"}</h1>`
    + `<p class="cl-biz">${d.lines != null ? `${esc(String(d.lines))} invoice lines, read in their browser. ` : ""}They were offered a walkthrough.</p>`
    + `<div class="cl-row"><p class="cl-k">THE TEXT, FROM YOUR PHONE</p><p class="cl-msg" data-message>${esc(msg.text)}</p>`
    + `<p>${msg.sms ? `<a class="btn" href="${esc(msg.sms)}" data-text>Text it</a> ` : ""}<button type="button" class="cl-link" data-copy-message>Copy the text</button></p></div></article>`;
}

/** A demo booked on a practice call: what would have gone out, and the demo to rehearse with the same owner. */
function practiceBooked(b) {
  return `<article class="cl-booked" data-booked><p class="cl-k">BOOKED, IN PRACTICE</p><h1 class="cl-first">${esc(b.lead.first)}, ${esc(timeSaid(b.at, b.lead.tz))}</h1>`
    + `<p class="cl-biz">On a real call the invite and the text to send show here, and the demo goes under Demos with the caller's name on it.</p>`
    + `<p><a class="btn" href="${esc(rehearseLink({ ...b.lead, file: true }))}" target="_blank" rel="noopener" data-rehearse>Rehearse ${esc(b.lead.business)}'s demo</a></p>`
    + `<button type="button" class="cl-link" data-booked-next>Next practice call ${kbd("Enter")}</button></article>`;
}

export function callerBody(state, ui = {}) {
  if (!state) return `<section class="cl" data-caller><p class="hq-quiet">Reading the list.</p></section>`;
  if (ui.booked) return `<section class="cl" data-caller>${strip(state, ui)}<div class="cl-cols cl-one">${state.practice ? practiceBooked(ui.booked) : bookedPanel(ui.booked, { next: true })}</div><p class="cl-said" role="status" aria-live="polite">${esc(ui.said ?? "")}</p></section>`;
  const said = ui.said ? `<p class="cl-said" role="status" aria-live="polite">${esc(ui.said)}</p>` : `<p class="cl-said" role="status" aria-live="polite"></p>`;
  if (ui.view === "settings") return `<section class="cl" data-caller>${strip(state, ui)}<div class="cl-cols cl-one">${settingsPanel(state, ui.settingsSaid)}</div>${said}</section>`;
  if (!state.lead) {
    return `<section class="cl" data-caller>${strip(state, ui)}<div class="cl-cols cl-one"><article class="cl-script"><p class="cl-say">${esc(state.closed)}</p></article></div>${said}</section>`;
  }
  return `<section class="cl" data-caller>${strip(state, ui)}<div class="cl-cols">${leadColumn(state.lead, ui, state.practice)}${centre(state, ui)}${objections(state, ui)}</div>${outcomes(state, ui)}${said}</section>`;
}
