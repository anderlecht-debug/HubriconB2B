/**
 * The address an owner is sent to join their call, hubricon.com/join/<demo> (api/book.js; lib/meet.js joinLink). With a
 * room it goes straight on. Without one it is a page in the site's own look: when their call is, that this is the right
 * place, and what to do, in words for where the call stands. A page that is waiting asks again by itself (assets/join.js)
 * and goes on when there is a room; its button asks again where a browser won't. Nothing here says why there is no room:
 * the private page says that, to whoever can mend it (lib/closers_page.js roomAsk).
 *
 *   joinState(call, now)     lost (no such call), cancelled, over (three hours past), room, early, soon (its last 15
 *                            minutes) or late (its time has come)
 *   whenOf(at, tz)           the call's day and time on one clock: { day, clock, said, zone }
 *   handleJoin(request, { room, now, contact })   GET ?join=<demo>: on to the room, or the page; with &check=1, only { state }
 *                            room(id): lib/closers.js roomOf
 *
 * The browser reads whenOf from here too, so nothing of the server's is imported.
 */
import { MEET_MINUTES } from "./meet.js";

export const SOON_MINUTES = 15;
/** How long after its start a call's address still leads to its room; the room is somebody else's call by then. */
export const OPEN_FOR_MS = 3 * 3600e3;
const HOME_ZONE = "America/Chicago";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function joinState(call, now = new Date()) {
  if (!call) return "lost";
  if (call.cancelled) return "cancelled";
  const start = Date.parse(call.at), t = now.getTime();
  if (start + OPEN_FOR_MS < t) return "over";
  if (call.room) return "room";
  return t < start - SOON_MINUTES * 60e3 ? "early" : t < start ? "soon" : "late";
}

export function whenOf(at, tz) {
  let zone = tz || HOME_ZONE;
  try { new Intl.DateTimeFormat("en-US", { timeZone: zone }); } catch { zone = HOME_ZONE; }
  const f = (o) => new Intl.DateTimeFormat("en-US", { timeZone: zone, ...o }), d = new Date(at);
  const day = f({ weekday: "long", month: "long", day: "numeric" }).format(d), clock = f({ hour: "numeric", minute: "2-digit" }).format(d).replace(/\s/g, " ");
  return { day, clock, said: `${day} at ${clock}`, zone: f({ timeZoneName: "longGeneric" }).formatToParts(d).find((p) => p.type === "timeZoneName").value };
}

const WAITING = new Set(["early", "soon", "late", "failed"]);
const BOOK = (said) => `<a class="btn btn-lg" href="/book">${said} <span class="arrow" aria-hidden="true">→</span></a>`;

/** What each case says: its heading, its words, and the one thing to press. mail(words, subject): the address the site gives. */
function wordsFor(state, { call, when, mail, again }) {
  const was = when ? `It was set for ${esc(when.said)}, ${esc(when.zone)}. ` : "";
  return {
    early: { h: call?.moved ? "Your call was moved." : "You&#39;re in the right place.",
      say: `${call?.moved ? "This is the new time, and this is still where you join your video call with our team." : "This is where you join your video call with our team."} Open this page again at that time and it lets you in here.`,
      act: again("Check now"),
      more: `Need a different time? ${call?.site ? "Use the Reschedule link in your confirmation email, or write" : "Write"} to ${mail()}.` },
    soon: { h: "Your call starts soon.", say: "This is the right place. Stay on this page and it lets you in here as soon as the room opens.", act: again("Check again"),
      more: `Still on this page when your call should have started? Tell us you&#39;re here: write to ${mail(null, "I'm here for my call")} and we&#39;ll reply with a way in or a new time.` },
    late: { h: "Sorry to keep you waiting.", say: "This is the right place. Your call should have started, and the room isn&#39;t open yet. Stay on this page and it lets you in here as soon as it is.",
      act: `${mail("Write to us", "I'm here for my call", "btn btn-lg")}${again("Check again")}`,
      more: `Tell us you&#39;re here, at ${mail(null, "I'm here for my call")}, and we&#39;ll reply with a way in or a new time.` },
    failed: { h: "Your call didn&#39;t load.", say: "The fault is ours, not your link. Try again in a minute, on this same page.", act: again("Try again"),
      more: `If it&#39;s time for your call now, write to ${mail(null, "I'm here for my call")} and we&#39;ll reply with a way in or a new time.` },
    cancelled: { h: "This call was cancelled.", say: `${was}If you&#39;d still like to talk, pick another time.`, act: BOOK("Book a new time"), more: `If it shouldn&#39;t have been cancelled, write to ${mail()}.` },
    over: { h: "This call&#39;s time has passed.", say: `${was}If you&#39;d still like to talk, pick another time.`, act: BOOK("Book a new time"), more: `Or write to ${mail()}.` },
    lost: { h: "We couldn&#39;t find your call.", say: "The link may have lost a piece when it was copied. Open it again from the email, the text or the calendar it came in.", act: BOOK("Book a call"), more: `If it still doesn&#39;t open, write to ${mail()}.` },
  }[state];
}

const MARK = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M5 5L5 37.43L28.05 27.97A9 9 0 0 1 30.99 20.3L23.6 5ZM59 5L29.16 5L35.49 18.13A9 9 0 0 1 44.1 21.47L59 15.51ZM59 59L59 20.89L45.96 26.11A9 9 0 0 1 41.48 34.81L47.37 59ZM5 59L42.22 59L36.62 35.99A9 9 0 0 1 29.95 32.59L5 42.83Z" fill="currentColor"/></svg>`;

/** The page, in the booking funnel's own panel (book/confirmed.html, assets/book.css). id: the demo's, once it is known to be one. */
function joinPage(state, { call = null, id = null, contact }) {
  const when = call ? whenOf(call.at, call.tz) : null, waits = WAITING.has(state), here = id ? `/join/${id}` : "";
  const subject = (s) => (when ? `${s}, ${when.said}` : s);
  const mail = (said = null, about = "My call", cls = "") => `<a${cls ? ` class="${cls}"` : ""} href="mailto:${esc(contact)}?subject=${encodeURIComponent(subject(about))}">${esc(said ?? contact)}</a>`;
  const again = (said) => `<a class="bk-btn2" href="${here}" data-again>${said}</a>`;
  const w = wordsFor(state, { call, when, mail, again });
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hubricon.com</title>
<meta name="description" content="Your video call with our team at Hubricon. This page lets you in at the time of your call.">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
${waits ? `<noscript><meta http-equiv="refresh" content="30"></noscript>\n` : ""}<meta name="theme-color" content="#0b5fff">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,500;14..32,600;14..32,800&family=Geist+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="/assets/hubricon.css">
<link rel="stylesheet" href="/assets/book.css">
<link rel="stylesheet" href="/assets/enterprise.css">
</head>
<body class="site night x-page bk-page bk-drawer-page" data-join="${state}"${id ? ` data-id="${id}"` : ""}>
<main class="bk bk-drawer">
  <div class="bk-behind" aria-hidden="true">
    <img class="bk-behind-img" src="/assets/broll/aisle.jpg" alt="" width="1280" height="720">
    <div class="bk-behind-t"><span class="bk-behind-mark">${MARK}<b>Hubricon</b></span><p>Software that learns your business. <span>Then builds around it.</span></p></div>
  </div>
  <div class="bk-panel bk-join-panel">
    <div class="bk-panel-head">
      <a class="bk-join-mark" href="/" aria-label="Hubricon, home">${MARK}<span>Hubricon</span></a>
      <p class="bk-crumb">Your call</p>
    </div>
    <header class="bk-hero">
      <h1>${w.h}</h1>
${when && !["cancelled", "over"].includes(state) ? `      <p class="bk-when" data-at="${esc(call.at)}" data-tz="${esc(call.tz ?? "")}"><span>${esc(when.said)}</span> <small><span>${esc(when.zone)}</span>. ${MEET_MINUTES} minutes.</small></p>\n` : ""}      <p class="bk-lede">${w.say}</p>
    </header>
    <p class="bk-actions bk-actions-start bk-join-acts">${w.act}</p>
${waits ? `    <p class="bk-hint bk-join-said" role="status" data-said></p>\n` : ""}    <p class="bk-hint bk-join-more">${w.more}</p>
  </div>
</main>
${waits ? `<script type="module" src="/assets/join.js"></script>\n` : ""}</body>
</html>
`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEPT_OUT = { "cache-control": "no-store", "referrer-policy": "no-referrer", "x-robots-tag": "noindex" };

export async function handleJoin(request, { room = null, now = () => new Date(), contact = "hagen.simmons@hubricon.com" } = {}) {
  const q = new URL(request.url).searchParams, asked = q.get("join") ?? "", id = UUID.test(asked) ? asked : null;
  let call = null, state;
  try {
    if (!room) throw new Error("no database is set up here");
    call = await room(asked);
    state = joinState(call, now());
  } catch (err) {
    console.error("join:", err?.message ?? err);
    call = null; state = "failed";
  }
  const status = state === "failed" ? 503 : state === "lost" ? 404 : 200;
  if (q.get("check")) return new Response(JSON.stringify({ state }), { status, headers: { ...KEPT_OUT, "content-type": "application/json" } });
  if (state === "room") return new Response(null, { status: 302, headers: { ...KEPT_OUT, location: call.room } });
  return new Response(joinPage(state, { call, id, contact }), { status, headers: { ...KEPT_OUT, "content-type": "text/html; charset=utf-8" } });
}
