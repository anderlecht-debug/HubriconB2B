// The booking funnel in the browser (the overhaul of 2026-12-15): /book (apply, then pick a time, on one page with no
// reload) and /book/confirmed. The server decides everything that matters (lib/book.js): who qualifies, which times
// are open, and what a booking's link opens. This file asks one question a screen, saves the application from the
// first screen on, draws the times it is sent in the visitor's own time zone, and counts each step with the site's
// own analytics (assets/site.js track).
import { sourceCode, track } from "/assets/site.js";

const $ = (s) => document.querySelector(s);
const page = document.body.dataset.bk;
const ZONE = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Chicago"; } catch { return "America/Chicago"; } })();
const APPLY_KEY = "hubricon_apply", BOOKED_KEY = "hubricon_booked";
const kept = (k) => { try { return JSON.parse(sessionStorage.getItem(k) || "null"); } catch { return null; } };
const keep = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* a private window: nothing is kept */ } };
const fmt = (o) => new Intl.DateTimeFormat("en-US", { timeZone: ZONE, ...o });
const spaced = (s) => s.replace(/ /g, " ");
const clock = (at) => spaced(fmt({ hour: "numeric", minute: "2-digit" }).format(new Date(at)));
const dayLong = (at) => fmt({ weekday: "long", month: "long", day: "numeric" }).format(new Date(at));
const dayShort = (at) => fmt({ weekday: "short", month: "short", day: "numeric" }).format(new Date(at));
const dayKey = (at) => fmt({ year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(at));
// "Central Time", and the zone's own name where the browser has no word for it
const zoneName = (() => { for (const timeZoneName of ["longGeneric", "long", "short"]) { try { const p = fmt({ timeZoneName }).formatToParts(new Date()).find((x) => x.type === "timeZoneName"); if (p?.value) return p.value; } catch { /* an older browser: the next form */ } } return ZONE; })();

async function post(body) {
  try {
    const res = await fetch("/api/book", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  } catch { return { status: 0, data: {} }; }
}
const JOIN_MINUTES = 15;   // from this long before the call, the way in says to join (as lib/join.js SOON_MINUTES)
const FAILED = "That didn't go through. Check your connection and try again.";

/** The video slot: nothing at all until data/booking.json names a video. */
function video(url) {
  const box = $("#bk-video");
  if (!box || !url || !/^https:\/\//.test(url)) return false;
  const el = document.createElement(/\.(mp4|webm|mov)(\?|$)/i.test(url) ? "video" : "iframe");
  el.src = url;
  if (el.tagName === "VIDEO") { el.controls = true; el.preload = "metadata"; el.playsInline = true; el.dataset.track = "booking"; }
  else { el.title = "What happens on the call"; el.allow = "fullscreen; picture-in-picture"; el.loading = "lazy"; }
  box.replaceChildren(el);
  box.hidden = false;
  return true;
}

// ── /book ────────────────────────────────────────────────────────────────────────────────────────────────────────
// One panel, one form (2026-12-18): every question on the page at once, as a contact form is. Who to follow up with is
// saved as soon as it is given, so a visitor who stops halfway can still be called; the rest is sent with Submit.
if (page === "apply") {
  const form = $("#bk-form");
  const CONTACT = ["first", "email", "phone", "business", "website"];
  const ALL = [...CONTACT, "industry", "revenue", "team", "start", "pain", "software"];
  const MAY_BE_EMPTY = new Set(["phone", "website", "software"]);
  const state = { id: null, answers: {}, sms: false, stage: "apply", started: false, ...(kept(APPLY_KEY) ?? {}) };
  // a booking being moved (its own link, /book?move=<token>): the token, and the time it holds now
  let moving = null, current = null, saving = null;
  const field = (name) => form.elements.namedItem(name);
  const val = (n) => String(field(n).value ?? "").trim();
  const save = () => keep(APPLY_KEY, { id: state.id, answers: state.answers, sms: state.sms, stage: state.stage, started: state.started });
  const crumb = (t) => { $("#bk-crumb-t").textContent = t; };
  // what was given: an empty choice or an empty box is left out, so the server only reads what is there
  const read = (names) => Object.fromEntries(names.map((n) => [n, val(n)]).filter(([n, v]) => v !== "" || MAY_BE_EMPTY.has(n)));

  /** The first thing on the form still missing or wrong, in plain words, and the control to go to. */
  function check(names = ALL) {
    const no = (say, n) => ({ say, el: field(n) });
    for (const n of names) {
      const v = val(n);
      if (n === "first" && !v) return no("What's your first name?", n);
      if (n === "email" && (!v || !field("email").checkValidity())) return no("That email doesn't look right.", n);
      if (n === "phone") { const d = v.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); if (d && d.length !== 10) return no("That number needs 10 digits. Leave it empty to skip it.", n); }
      if (n === "business" && !v) return no("What's your business called?", n);
      if (n === "website" && v && !/^[^\s]+\.[^\s]{2,}$/.test(v)) return no("That website doesn't look right. Leave it empty if you have none.", n);
      if (n === "industry" && !v) return no("Pick what your business does.", n);
      if (n === "revenue" && !v) return no("Pick your yearly revenue.", n);
      if (n === "team" && !v) return no("Pick how many people work in the business.", n);
      if (n === "start" && !v) return no("Pick when you would want to start.", n);
      if (n === "pain" && v.length < 10) return no("Tell us in a sentence what you want gone.", n);
    }
    return null;
  }
  /** What is wrong, said under the field it is about (and read out once); with no field, above the button. */
  function wrong(say, el) {
    for (const x of form.querySelectorAll("[aria-invalid]")) { x.removeAttribute("aria-invalid"); x.removeAttribute("aria-describedby"); }
    for (const x of form.querySelectorAll(".bk-row-err")) x.remove();
    const row = say && el instanceof Element ? el.closest(".bk-row, .bk-consent-box") : null;
    $("#bk-error").textContent = say;
    $("#bk-error").classList.toggle("sr-only", Boolean(row));
    if (row) { const note = document.createElement("span"); note.className = "bk-row-err"; note.id = "bk-row-err"; note.textContent = say; row.append(note); }
    if (el instanceof Element && say) { el.setAttribute("aria-invalid", "true"); el.setAttribute("aria-describedby", row ? "bk-row-err" : "bk-error"); el.focus({ preventScroll: true }); el.scrollIntoView?.({ block: "center" }); }
  }
  const busy = (on, words) => { $("#bk-next").disabled = on; $("#bk-next-t").textContent = words; };
  function consentWords() {
    for (const el of form.querySelectorAll("[data-consent]")) el.hidden = el.dataset.consent !== (state.sms ? "sms" : "email");
  }

  /** Who to follow up with: saved once, as soon as a name, an email and a business are there. */
  function saveContact() {
    if (state.id || saving || check(CONTACT)) return saving;
    saving = post({ apply: { ...read(CONTACT), tz: ZONE, src: sourceCode() || undefined, fax: field("fax").value || undefined } }).then((r) => {
      if (r.status === 200 && r.data.application?.id) {
        state.id = r.data.application.id; state.sms = r.data.sms === true;
        if (!state.started) { state.started = true; track("application_started", { src: sourceCode() || "direct" }); }
        consentWords(); save();
      }
      saving = null;
      return r;
    });
    return saving;
  }

  form.addEventListener("input", () => {
    if ($("#bk-error").textContent) wrong("", null);
    Object.assign(state.answers, read(ALL)); save();
  });
  form.addEventListener("change", (e) => { if (CONTACT.includes(e.target.name)) saveContact(); });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const bad = check();
    if (bad) return wrong(bad.say, bad.el);
    busy(true, "Checking");
    const smsShown = !form.querySelector('[data-consent="sms"]').hidden;
    if (saving) await saving;
    if (!state.id) {
      const r = await saveContact();
      if (!state.id) { busy(false, "Submit"); return wrong(r?.data?.say ?? FAILED, r?.data?.field ? field(r.data.field) : null); }
    }
    // the reminders box says what it will send: if texts turned out to be on, they read the new words before they tick it
    if (state.sms !== smsShown && field("consent").checked) {
      consentWords(); field("consent").checked = false; busy(false, "Submit");
      return wrong("The reminders now include text messages. Tick the box again if you want them.", field("consent"));
    }
    Object.assign(state.answers, read(ALL));
    const r = await post({ apply: { id: state.id, ...state.answers, tz: ZONE, consent: field("consent").checked, done: true } });
    busy(false, "Submit");
    if (r.status !== 200) {
      if (r.data.restart) { state.id = null; save(); return wrong("We lost your place. Press Submit again.", null); }
      return wrong(r.data.say ?? FAILED, r.data.field && field(r.data.field) instanceof Element ? field(r.data.field) : null);
    }
    track("application_submitted", { revenue: state.answers.revenue, team: state.answers.team, industry: state.answers.industry });
    if (!r.data.qualified) {
      track("application_not_qualified", { revenue: state.answers.revenue });
      keep(APPLY_KEY, null);
      location.assign(r.data.go || "/book/not-a-fit");
      return;
    }
    track("application_qualified", { revenue: state.answers.revenue });
    openBook(r.data);
  });

  // ── step 2: the times, on the same page ──
  let times = [], days = { shown: 3, max: 5 }, more = false, picked = null;
  const bookForm = $("#bk-times");
  function drawDays() {
    const groups = new Map();
    for (const t of times) { const k = dayKey(t.at); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
    const all = [...groups.values()].slice(0, days.max), shown = all.slice(0, more ? days.max : days.shown);
    if (!shown.some((g) => g.some((t) => t.at === picked))) picked = null;
    const box = $("#bk-days");
    box.replaceChildren(...shown.map((g) => {
      const f = document.createElement("fieldset"), l = document.createElement("legend"), slots = document.createElement("div");
      f.className = "bk-day"; l.textContent = dayLong(g[0].at); slots.className = "bk-slots";
      for (const t of g) {
        const lab = document.createElement("label"), inp = document.createElement("input"), s = document.createElement("span");
        lab.className = "bk-slot"; inp.type = "radio"; inp.name = "at"; inp.value = t.at; inp.checked = t.at === picked; s.textContent = clock(t.at);
        lab.append(inp, s); slots.append(lab);
      }
      f.append(l, slots); return f;
    }));
    if (!shown.length) { const p = document.createElement("p"); p.className = "bk-none-open"; p.textContent = "Every time in the next few days is taken. New times open each morning."; box.append(p); }
    $("#bk-more-days").hidden = more || all.length <= days.shown;
    said();
  }
  function said() {
    state.pickedSaid = picked ? `${dayShort(picked)}, ${clock(picked)}` : "";
    $("#bk-book-t").textContent = picked ? `${moving ? "Move my call to" : "Book"} ${dayShort(picked)}, ${clock(picked)}` : moving ? "Move my call" : "Book my call";
  }
  function openBook(d, { focus = true } = {}) {
    state.stage = "book"; save();
    times = d.times ?? []; days = d.days ?? days;
    $("#bk-apply").hidden = true; $("#bk-book").hidden = false;
    $("#bk-map-biz").textContent = d.business || state.answers.business || "your business";
    $("#bk-map-pain").textContent = d.pain ? `: “${d.pain}”` : ".";
    $("#bk-zone").textContent = `Your time zone: ${zoneName}`;
    video(d.video);
    crumb(moving ? "Move your call" : "Pick a time");
    drawDays();
    if (focus) { scrollTo({ top: 0 }); $("#bk-book-h").focus({ preventScroll: true }); }
  }
  $("#bk-more-days").addEventListener("click", () => { more = true; drawDays(); $("#bk-days").querySelectorAll(".bk-day")[days.shown]?.querySelector("input")?.focus(); });
  $("#bk-days").addEventListener("change", (e) => { if (e.target.name === "at") { picked = e.target.value; $("#bk-book-error").textContent = ""; said(); } });
  bookForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("#bk-book-error");
    if (!picked) { err.textContent = "Pick a time to continue."; $("#bk-days").querySelector("input")?.focus(); return; }
    $("#bk-book-go").disabled = true;
    const r = await post(moving ? { move: { token: moving, at: picked } } : { book: { application: state.id, at: picked, tz: ZONE } });
    $("#bk-book-go").disabled = false;
    const booked = r.data.booked;
    if (r.status === 200 || (r.status === 409 && booked)) {
      if (r.status === 200) track(moving ? "call_rescheduled" : "call_booked", { src: sourceCode() || "direct" });
      // the application goes with the booking, so a call cancelled later is booked again without a second form
      keep(BOOKED_KEY, { ...booked, application: moving ? kept(BOOKED_KEY)?.application : state.id }); keep(APPLY_KEY, null);
      location.assign(`/book/confirmed${booked.token ? `?m=${encodeURIComponent(booked.token)}` : ""}`);
      return;
    }
    if (r.data.go) { keep(APPLY_KEY, null); location.assign(r.data.go); return; }
    err.textContent = r.data.say ?? FAILED;
    if (r.data.times) { times = r.data.times; picked = null; drawDays(); }
  });

  // ── how the page opens: a booking being moved, an application picked up where it was left, or the empty form ──
  for (const [n, v] of Object.entries(state.answers)) { const el = field(n); if (el && !(el instanceof RadioNodeList)) el.value = v; }
  consentWords();
  const moveToken = new URLSearchParams(location.search).get("move");
  track("book_view", { src: sourceCode() || "direct", mode: moveToken ? "move" : "apply" });
  if (moveToken) {
    post({ times: { token: moveToken } }).then((r) => {
      if (r.status !== 200) { $("#bk-notice").textContent = r.data.say ?? "That link no longer works. You can book a new call below."; $("#bk-notice").hidden = false; return; }
      moving = moveToken; current = r.data.current.at; state.answers = { business: r.data.business };
      openBook(r.data);
      $("#bk-book-h").innerHTML = 'Pick a new time for your call.';
      $("#bk-map").textContent = `Your call is set for ${dayLong(current)} at ${clock(current)}. Pick a new time below, and that one opens again.`;
    });
  } else if (state.stage === "book" && state.id) {
    post({ times: { application: state.id } }).then((r) => {
      if (r.status === 200) return openBook(r.data, { focus: false });
      state.stage = "apply"; if (r.data.restart) state.id = null;
      save();
      if (r.data.go && r.data.go !== "/book") location.assign(r.data.go);
    });
  } else if (kept(BOOKED_KEY)?.token) {
    // back here with a call already booked: say so, with the way to it, so nobody books a second by accident
    const { token } = kept(BOOKED_KEY);
    post({ booking: { token } }).then((r) => {
      const at = r.status === 200 && r.data.booked?.at;
      if (!at || Date.parse(at) < Date.now()) return;
      $("#bk-notice").replaceChildren(`You already have a call on ${dayLong(at)} at ${clock(at)}. `,
        Object.assign(document.createElement("a"), { href: `/book/confirmed?m=${encodeURIComponent(token)}`, textContent: "See it, move it or cancel it" }), ".");
      $("#bk-notice").hidden = false;
    });
  }
  // the close button goes back to the page they came from on this site, or home
  $("[data-close]")?.addEventListener("click", (e) => {
    try { if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) { e.preventDefault(); history.back(); } } catch { /* home */ }
  });
}

// ── /book/confirmed ──────────────────────────────────────────────────────────────────────────────────────────────
if (page === "confirmed") (async () => {
  const token = new URLSearchParams(location.search).get("m");
  const only = (id) => { for (const x of ["bk-done", "bk-cancelled", "bk-none"]) $(`#${x}`).hidden = x !== id; };
  // what this browser kept is this page's booking when the link names it, or names none. Another booking's link never
  // touches it: that one may still be live
  const held = kept(BOOKED_KEY), same = Boolean(held) && (!token || held.token === token), mine = token ?? held?.token;
  // a cancelled call's application is free to book again: /book opens on its times, not on the empty form
  const rebook = (id) => { if (held && !same) return; keep(BOOKED_KEY, null); if (id) keep(APPLY_KEY, { id, answers: {}, stage: "book", started: true }); };
  let b = null, filmed = false;

  /** The way in, saying when it is for: days ahead nobody is invited to press it now, though the link works at any time. */
  function joinSaid() {
    if (!b?.link || !/^https:\/\//.test(b.link)) return;
    const now = Date.now() >= Date.parse(b.at) - JOIN_MINUTES * 60e3;
    $("#bk-join-a").href = b.link;
    $("#bk-join-a").textContent = now ? "Join the video call" : `Join on ${dayShort(b.at)} at ${clock(b.at)}`;
    $("#bk-join-t").textContent = now ? "It's time. This takes you in." : "Press it then. Your confirmation email has the same link.";
    $("#bk-join").hidden = false;
  }
  setInterval(joinSaid, 20e3);   // a page left open until the call

  /** One booking on the page. Drawn again when the server's answer differs from what was kept. */
  function show(next) {
    b = next;
    $("#bk-when").innerHTML = "";
    $("#bk-when").append(`${dayLong(b.at)} at ${clock(b.at)}`, Object.assign(document.createElement("small"), { textContent: `${zoneName}. ${b.minutes ?? 20} minutes.` }));
    if (b.moved) $("#bk-done-h").innerHTML = 'Your call is moved.';
    joinSaid();
    $("#bk-cal-google").href = b.calendar.google;
    $("#bk-cal-outlook").href = b.calendar.outlook;
    $("#bk-cal-ics").href = URL.createObjectURL(new Blob([b.calendar.ics], { type: "text/calendar" }));
    // the booking's own links: move it, cancel it, add a file to it. Without a token there is the address to write to.
    const own = b.token ? encodeURIComponent(b.token) : null;
    $("#bk-manage").hidden = !own; $("#bk-manage-mail").hidden = Boolean(own);
    if (own) {
      $("#bk-move").href = `/book?move=${own}`;
      $("#bk-file-link").href = `/start?meet=${own}&add=file`; $("#bk-check-file").hidden = false;
    }
    if (!filmed) { filmed = video(b.video); $("#bk-check-video").hidden = !filmed; }
    $("#bk-check-text").hidden = !b.sms;
    if (b.email) $("#bk-check-to").textContent = `, at ${b.email}`;
    $("#bk-cancel-q").textContent = `Cancel your call on ${dayLong(b.at)} at ${clock(b.at)}?`;
    only("bk-done");
  }

  const ask = $("#bk-cancel-ask"), open = (on) => { ask.hidden = !on; $("#bk-cancel").setAttribute("aria-expanded", String(on)); };
  $("#bk-cancel").addEventListener("click", () => { open(ask.hidden); if (!ask.hidden) $("#bk-cancel-yes").focus(); });
  $("#bk-cancel-no").addEventListener("click", () => { open(false); $("#bk-cancel").focus(); });
  $("#bk-cancel-yes").addEventListener("click", async () => {
    $("#bk-cancel-yes").disabled = true;
    const r = await post({ cancel: { token: b.token } });
    $("#bk-cancel-yes").disabled = false;
    if (r.status !== 200) { $("#bk-cancel-error").textContent = r.data.say ?? FAILED; return; }
    track("call_cancelled", {});
    b = null;
    rebook(r.data.application ?? held?.application);
    only("bk-cancelled"); scrollTo({ top: 0 }); $("#bk-cancelled-h").focus({ preventScroll: true });
  });

  // what was kept shows at once; then the booking as it stands, since it may have been moved or cancelled elsewhere
  if (same) show(held);
  if (!mine) return only("bk-none");
  const r = await post({ booking: { token: mine } });
  if (same && !b) return;                                  // cancelled here while the answer was on its way
  if (r.status === 200 && r.data.cancelled) { rebook(held?.application); only("bk-cancelled"); }
  else if (r.status === 200) { if (same || !held) keep(BOOKED_KEY, { ...r.data.booked, application: held?.application }); show(r.data.booked); }
  else if (r.status === 404) { if (same) keep(BOOKED_KEY, null); only("bk-none"); }
  else if (!same) {
    $("#bk-none h1").textContent = "Your booking didn't load.";
    $("#bk-none .bk-lede").textContent = "Your call has not changed. Check your connection and open the link again.";
    $("#bk-none .bk-actions").hidden = true;
    only("bk-none");
  }
})();

// A visitor who said what they still do by hand on the home page (assets/home.js) finds it waiting in the question
// that asks for it. It was kept in their own browser, and is theirs to change before they send anything.
try {
  const said = sessionStorage.getItem("hubricon_pain");
  const field = document.querySelector('textarea[name="pain"]');
  if (said && field && !field.value) { field.value = said.slice(0, 1000); field.dispatchEvent(new Event("input", { bubbles: true })); }
} catch (e) { /* no storage: they type it */ }
