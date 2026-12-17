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
if (page === "apply") {
  const form = $("#bk-form"), screens = [...form.querySelectorAll(".bk-screen")];
  const names = { contact: ["first", "email", "phone", "business", "website"], industry: ["industry"], revenue: ["revenue"], team: ["team"], pain: ["pain"], software: ["software"], start: ["start"] };
  const LAST = screens.length - 1;
  const state = { id: null, i: 0, answers: {}, sms: false, stage: "apply", started: false, ...(kept(APPLY_KEY) ?? {}) };
  // a booking being moved (its own link, /book?move=<token>): the token, and the time it holds now
  let moving = null, current = null;
  const field = (name) => form.elements.namedItem(name);
  const labelOf = (name) => form.querySelector(`input[name="${name}"]:checked`)?.closest("label")?.textContent.trim() ?? "";
  const save = () => keep(APPLY_KEY, { id: state.id, i: state.i, answers: state.answers, sms: state.sms, stage: state.stage, started: state.started });

  function progress(pct, n, t) {
    $("#bk-bar").style.setProperty("--bk-at", `${pct}%`);
    $("#bk-bar").setAttribute("aria-valuenow", String(Math.round(pct)));
    $("#bk-step-n").textContent = n; $("#bk-step-t").textContent = t;
  }
  /** The summary: what they entered, beside the step on a wide screen and as one line above it on a phone. */
  function summary(next) {
    const a = state.answers, rows = [];
    const row = (k, v) => { if (v) rows.push([k, v]); };
    if (moving) { row("Business", a.business); row("Booked for", current ? `${dayShort(current)}, ${clock(current)}` : ""); row("New time", state.pickedSaid); }
    else {
      row("Name", a.first); row("Business", a.business); row("What you do", labelOf("industry")); row("Yearly revenue", labelOf("revenue"));
      row("Team", labelOf("team")); row("Start", labelOf("start")); row("Time", state.pickedSaid);
    }
    const dl = $("#bk-sum");
    dl.replaceChildren(...rows.map(([k, v]) => { const d = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = k; dd.textContent = v; d.append(dt, dd); return d; }));
    $("#bk-sum-empty").hidden = rows.length > 0;
    $("#bk-line").textContent = a.business ? `${a.business} · ${next}` : "Seven short questions, then pick a time.";
    [...$("#bk-steps3").children].forEach((li, n) => li.classList.toggle("is-on", n === (state.stage === "book" ? 1 : 0)));
  }

  function show(i, { focus = true } = {}) {
    state.i = i;
    screens.forEach((s, n) => { s.hidden = n !== i; });
    $("#bk-q-n").textContent = `Question ${i + 1} of ${screens.length}`;
    $("#bk-back").hidden = i === 0;
    $("#bk-next-t").textContent = i === LAST ? "See if I qualify" : "Continue";
    $("#bk-error").textContent = "";
    progress(4 + (i / screens.length) * 29, "Step 1 of 3", "Apply");
    summary("Next: pick a time");
    if (focus) (screens[i].querySelector("input:checked") ?? screens[i].querySelector("input:not(.bk-hp), textarea"))?.focus();
    save();
  }

  /** What this screen still needs, in plain words, and the control to go to. */
  function check(i) {
    const key = screens[i].dataset.screen, v = (n) => String(field(n).value ?? "").trim();
    const no = (say, el) => ({ say, el });
    if (key === "contact") {
      if (!v("first")) return no("What's your first name?", field("first"));
      if (!v("email") || !field("email").checkValidity()) return no("That email doesn't look right.", field("email"));
      const digits = v("phone").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
      if (digits && digits.length !== 10) return no("That number needs 10 digits. Leave it empty to skip it.", field("phone"));
      if (!v("business")) return no("What's your business called?", field("business"));
      if (v("website") && !/^[^\s]+\.[^\s]{2,}$/.test(v("website"))) return no("That website doesn't look right. Leave it empty if you have none.", field("website"));
    } else if (key === "pain") {
      if (v("pain").length < 10) return no("Tell us in a sentence what you want gone.", field("pain"));
    } else if (key !== "software" && !form.querySelector(`input[name="${key}"]:checked`)) {
      return no("Pick one to continue.", form.querySelector(`input[name="${key}"]`));
    }
    return null;
  }
  function wrong(say, el) {
    $("#bk-error").textContent = say;
    for (const x of form.querySelectorAll("[aria-invalid]")) { x.removeAttribute("aria-invalid"); x.removeAttribute("aria-describedby"); }
    if (el && el.type !== "radio") { el.setAttribute("aria-invalid", "true"); el.setAttribute("aria-describedby", "bk-error"); }
    el?.focus();
  }
  // a screen's answers: a picked option's id, or what was typed
  const read = (i) => Object.fromEntries(names[screens[i].dataset.screen].map((n) => [n, String(field(n).value ?? "").trim()]));
  const busy = (on, words) => { $("#bk-next").disabled = on; if (words) $("#bk-next-t").textContent = words; };

  form.addEventListener("input", () => { if ($("#bk-error").textContent) wrong("", null); });
  $("#bk-back").addEventListener("click", () => show(Math.max(0, state.i - 1)));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const i = state.i, bad = check(i);
    if (bad) return wrong(bad.say, bad.el);
    const now = read(i);
    Object.assign(state.answers, now);
    if (i === 0) {
      // who to follow up with: saved before anything else is asked
      busy(true);
      const r = await post({ apply: { ...(state.id ? { id: state.id } : {}), ...now, tz: ZONE, src: sourceCode() || undefined, fax: field("fax").value || undefined } });
      busy(false);
      if (r.status === 404) { state.id = null; return wrong("We lost your place. Press Continue again.", null); }
      if (r.status !== 200) return wrong(r.data.say ?? FAILED, r.data.field ? field(r.data.field) : null);
      state.id = r.data.application.id; state.sms = r.data.sms === true;
      if (!state.started) { state.started = true; track("application_started", { src: sourceCode() || "direct" }); }
      consentWords();
      return show(1);
    }
    if (i < LAST) {
      // each answer is saved as it is given; the last screen sends them all again, so a save that fails loses nothing
      post({ apply: { id: state.id, ...now } });
      return show(i + 1);
    }
    busy(true, "Checking");
    const r = await post({ apply: { id: state.id, ...state.answers, tz: ZONE, consent: field("consent").checked, done: true } });
    busy(false, "See if I qualify");
    if (r.status !== 200) {
      if (r.data.restart) { state.id = null; save(); show(0); return wrong("We lost your place. Check your details and continue.", null); }
      const at = r.data.field ? screens.findIndex((s) => names[s.dataset.screen].includes(r.data.field)) : -1;
      if (at >= 0 && at !== i) show(at);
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
  function consentWords() {
    for (const el of form.querySelectorAll("[data-consent]")) el.hidden = el.dataset.consent !== (state.sms ? "sms" : "email");
  }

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
    summary(moving ? "Pick a new time" : "Next: your confirmation");
  }
  function openBook(d, { focus = true } = {}) {
    state.stage = "book"; save();
    times = d.times ?? []; days = d.days ?? days;
    $("#bk-apply").hidden = true; $("#bk-book").hidden = false;
    $("#bk-map-biz").textContent = d.business || state.answers.business || "your business";
    $("#bk-map-pain").textContent = d.pain ? `: “${d.pain}”` : ".";
    $("#bk-zone").textContent = `Your time zone: ${zoneName}`;
    video(d.video);
    progress(50, "Step 2 of 3", "Pick a time");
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
      keep(BOOKED_KEY, booked); keep(APPLY_KEY, null);
      location.assign(`/book/confirmed${booked.token ? `?m=${encodeURIComponent(booked.token)}` : ""}`);
      return;
    }
    if (r.data.go) { keep(APPLY_KEY, null); location.assign(r.data.go); return; }
    err.textContent = r.data.say ?? FAILED;
    if (r.data.times) { times = r.data.times; picked = null; drawDays(); }
  });

  // ── how the page opens: a booking being moved, an application picked up where it was left, or the first screen ──
  for (const [n, val] of Object.entries(state.answers)) {
    const el = field(n);
    if (el instanceof RadioNodeList) { const r = form.querySelector(`input[name="${n}"][value="${CSS.escape(val)}"]`); if (r) r.checked = true; } else if (el) el.value = val;
  }
  consentWords();
  const moveToken = new URLSearchParams(location.search).get("move");
  track("book_view", { src: sourceCode() || "direct", mode: moveToken ? "move" : "apply" });
  if (moveToken) {
    show(0, { focus: false });
    post({ times: { token: moveToken } }).then((r) => {
      if (r.status !== 200) { $("#bk-notice").textContent = r.data.say ?? "That link no longer works. You can book a new call below."; $("#bk-notice").hidden = false; return; }
      moving = moveToken; current = r.data.current.at; state.answers = { business: r.data.business };
      $("#bk-side").setAttribute("aria-label", "Your booking"); $("#bk-side .bk-side-k").textContent = "Your booking";
      openBook(r.data);
      $("#bk-book-h").innerHTML = 'Pick a <em class="key">new time</em> for your call.';
      $("#bk-map").textContent = `Your call is set for ${dayLong(r.data.current.at)} at ${clock(r.data.current.at)}. Pick a new time below, and that one opens again.`;
    });
  } else if (state.stage === "book" && state.id) {
    show(Math.min(state.i, LAST), { focus: false });
    post({ times: { application: state.id } }).then((r) => {
      if (r.status === 200) return openBook(r.data, { focus: false });
      state.stage = "apply"; save();
      if (r.data.go && r.data.go !== "/book") location.assign(r.data.go);
    });
  } else show(Math.min(state.i, LAST), { focus: false });
}

// ── /book/confirmed ──────────────────────────────────────────────────────────────────────────────────────────────
if (page === "confirmed") (async () => {
  const token = new URLSearchParams(location.search).get("m");
  const only = (id) => { for (const x of ["bk-done", "bk-cancelled", "bk-none"]) $(`#${x}`).hidden = x !== id; };
  let b = kept(BOOKED_KEY);
  if (b && token && b.token !== token) b = null;
  if (!b && token) {
    const r = await post({ booking: { token } });
    if (r.status === 200 && r.data.cancelled) { only("bk-cancelled"); b = undefined; }
    else if (r.status === 200) b = r.data.booked;
  }
  if (b === null) only("bk-none");
  if (b) {
    $("#bk-when").innerHTML = "";
    $("#bk-when").append(`${dayLong(b.at)} at ${clock(b.at)}`, Object.assign(document.createElement("small"), { textContent: `${zoneName}. ${b.minutes ?? 20} minutes.` }));
    if (b.moved) $("#bk-done-h").innerHTML = 'Your call is <em class="key">moved</em>.';
    if (b.link && /^https:\/\//.test(b.link)) { $("#bk-join-a").href = b.link; $("#bk-join-a").target = "_blank"; $("#bk-join").hidden = false; }
    $("#bk-cal-google").href = b.calendar.google;
    $("#bk-cal-outlook").href = b.calendar.outlook;
    $("#bk-cal-ics").href = URL.createObjectURL(new Blob([b.calendar.ics], { type: "text/calendar" }));
    // the booking's own links: move it, cancel it, add a file to it. Without a token there is the address to write to.
    const own = b.token ? encodeURIComponent(b.token) : null;
    $("#bk-manage").hidden = !own; $("#bk-manage-mail").hidden = Boolean(own);
    if (own) {
      $("#bk-move").href = `/book?move=${own}`;
      $("#bk-file-link").href = `/start?meet=${own}`; $("#bk-check-file").hidden = false;
    }
    $("#bk-check-video").hidden = !video(b.video);
    $("#bk-check-text").hidden = !b.sms;
    if (b.email) $("#bk-check-to").textContent = `, at ${b.email}`;
    $("#bk-cancel-q").textContent = `Cancel your call on ${dayLong(b.at)} at ${clock(b.at)}?`;
    only("bk-done");

    const ask = $("#bk-cancel-ask"), open = (on) => { ask.hidden = !on; $("#bk-cancel").setAttribute("aria-expanded", String(on)); };
    $("#bk-cancel").addEventListener("click", () => { open(ask.hidden); if (!ask.hidden) $("#bk-cancel-yes").focus(); });
    $("#bk-cancel-no").addEventListener("click", () => { open(false); $("#bk-cancel").focus(); });
    $("#bk-cancel-yes").addEventListener("click", async () => {
      $("#bk-cancel-yes").disabled = true;
      const r = await post({ cancel: { token: b.token } });
      $("#bk-cancel-yes").disabled = false;
      if (r.status !== 200) { $("#bk-cancel-error").textContent = r.data.say ?? FAILED; return; }
      track("call_cancelled", {});
      keep(BOOKED_KEY, null);
      only("bk-cancelled"); scrollTo({ top: 0 }); $("#bk-cancelled-h").focus({ preventScroll: true });
    });
  }
})();

// A visitor who said what they still do by hand on the home page (assets/home.js) finds it waiting in the question
// that asks for it. It was kept in their own browser, and is theirs to change before they send anything.
try {
  const said = sessionStorage.getItem("hubricon_pain");
  const field = document.querySelector('textarea[name="pain"]');
  if (said && field && !field.value) { field.value = said.slice(0, 1000); field.dispatchEvent(new Event("input", { bubbles: true })); }
} catch (e) { /* no storage: they type it */ }
