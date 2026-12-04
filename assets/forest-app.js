// The Forest in the browser (docs/build/SPEC.md section 12, task 8a): Hagen signs in with the magic
// link and a code from his authenticator app (Supabase's TOTP factor), the session stays on this
// device, and /api/forest is asked again every 30 seconds while the page is in view, so it updates
// without a refresh. A tree opens that client's own screens, read-only, with "Viewing as" across the top.
// At the foot of ALERTS, this device's push alerts go on and off (task 8c). #caller is the caller (task 9b):
// the keys below run a call without the mouse, and an outcome loads the next lead at once while it saves.
// Meet booked (task 9c) shows the invite, the text to send and the demo; #demo=<Meet> is that demo, Henderson
// Supply's sample screens with the prospect's name and city on them, read-only, under SAMPLE DATA. Demo mode
// (task 10d) walks it through the call's six steps; #present=<Meet> is Hagen's presenter strip beside it.
import { forestPage, pushPanel, viewingStrip } from "/lib/forest_page.js";
import { BLOCK_OFF_MIN, BLOCK_ON_MIN, OBJECTIONS } from "/lib/caller.js";
import { meetTimes, personalise } from "/lib/meet.js";
import { ownerPage } from "/lib/owner_page.js";
import { BEATS, answersOf, figuresFor, move, sayFor } from "/lib/demo.js";
import { demoStage, leftSay, presenterStrip } from "/lib/demo_page.js";

const SUPABASE_URL = "https://cgqvdnhgbfxikzdqqaws.supabase.co";
const SUPABASE_KEY = "sb_publishable_byrEWlQDgM9fDW-2bwIA3w_XA0mrg5X";
const KEY = "hubricon_forest_session";
const EVERY_MS = 30000;
const $ = (s, el = document) => el.querySelector(s);

// ── the session, kept on this device apart from any owner's ──
const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s?.access_token ? s : null; } catch { return null; } };
const forget = () => { try { localStorage.removeItem(KEY); } catch { /* private mode */ } };
const keep = (d, s = {}) => save({ access_token: d.access_token, refresh_token: d.refresh_token || s.refresh_token, expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600) });

if (location.hash.includes("access_token=")) {
  const h = new URLSearchParams(location.hash.slice(1));
  save({ access_token: h.get("access_token"), refresh_token: h.get("refresh_token"), expires_at: Number(h.get("expires_at") || 0) });
  history.replaceState(null, "", location.pathname);
}

async function session() {
  const s = load();
  if (!s) return null;
  if (!s.expires_at || s.expires_at * 1000 > Date.now() + 60000) return s;
  if (!s.refresh_token) { forget(); return null; }
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST", headers: { apikey: SUPABASE_KEY, "content-type": "application/json" }, body: JSON.stringify({ refresh_token: s.refresh_token }),
    });
    if (!res.ok) throw new Error("expired");
    const d = await res.json();
    keep(d, s);
    return load();
  } catch { forget(); return null; }
}

async function auth(path, method = "GET", body) {
  const s = await session();
  const res = await fetch(`${SUPABASE_URL}/auth/v1${path}`, {
    method, headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${s?.access_token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  return { ok: res.ok, data };
}

// ── the screens before the Forest ──
function only(id) {
  for (const s of ["signin", "code", "closed"]) $(`#${s}`).hidden = s !== id;
  if (id) $("#app").innerHTML = "";
}

$("#signin-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const said = $("#signin-said");
  said.textContent = "Sending…";
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/otp?redirect_to=${encodeURIComponent(location.origin + "/forest")}`, {
      method: "POST", headers: { apikey: SUPABASE_KEY, "content-type": "application/json" }, body: JSON.stringify({ email: $("#email").value.trim(), create_user: false }),
    });
    if (!res.ok) throw new Error("not sent");
    said.textContent = "The link is on its way. Open it on this device.";
  } catch {
    said.textContent = "I couldn't send it to that address.";
  }
});

// the second factor: a code from the app already set up, or a new one set up here, once
let factor = null;
async function askForCode(say) {
  only("code");
  $("#code-note").textContent = say ?? "";
  const { data } = await auth("/user");
  const verified = (data.factors ?? []).find((f) => f.factor_type === "totp" && f.status === "verified");
  if (verified) { factor = verified.id; $("#code-qr").hidden = true; $("#code-secret").hidden = true; return; }
  // none yet: clear any half-made one, then make the one this device will scan
  for (const f of (data.factors ?? []).filter((x) => x.status !== "verified")) await auth(`/factors/${f.id}`, "DELETE");
  const made = await auth("/factors", "POST", { factor_type: "totp", friendly_name: "Forest" });
  if (!made.ok) { $("#code-note").textContent = "I couldn't set up the code. Try again in a minute."; return; }
  factor = made.data.id;
  $("#code-said").textContent = "Scan this with your authenticator app, then enter the six-digit code it shows.";
  $("#code-qr").innerHTML = `<img alt="The code to scan" src="${made.data.totp.qr_code}">`;
  $("#code-qr").hidden = false;
  $("#code-secret").textContent = made.data.totp.secret;
  $("#code-secret").hidden = false;
}
$("#code-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const note = $("#code-note");
  note.textContent = "Checking…";
  const ch = await auth(`/factors/${factor}/challenge`, "POST", {});
  const v = ch.ok ? await auth(`/factors/${factor}/verify`, "POST", { challenge_id: ch.data.id, code: $("#otp").value.trim() }) : { ok: false };
  if (!v.ok) { note.textContent = "That code didn't match. Enter the one showing now."; return; }
  keep(v.data, load());
  $("#otp").value = "";
  note.textContent = "";
  open();
});
$("#signout").addEventListener("click", () => { forget(); only("signin"); });

// ── the Forest, its rooms, and a client's own screens ──
let view = null, viewing = null;
const rooms = { money: null, learning: null, activity: null, caller: null };
const ROOMS = ["money", "learning", "activity", "caller"];
let logQ = "";
// #money, #learning or #activity for the Forest's own rooms; #client=<id>, with &room=<room> and
// &account=<name> while Hagen moves through a client's screens
const here = () => {
  const raw = location.hash.slice(1);
  if (ROOMS.includes(raw)) return { forestRoom: raw, client: null };
  const h = new URLSearchParams(raw);
  if (h.get("demo")) return { forestRoom: "demo", client: null, demo: h.get("demo"), room: h.get("room") || "home" };
  // #present=<Meet>: the presenter strip for that demo, in a window Hagen does not share (task 10d)
  if (h.get("present")) return { forestRoom: "present", client: null, demo: h.get("present"), room: "home" };
  // #meet=<Meet>: a Meet booked on a call or on the site, opened from Hagen's alert (task 10a)
  if (h.get("meet")) return { forestRoom: "meet", client: null, meet: h.get("meet") };
  // #drop=<event>: a file dropped on /start by a visitor who said yes to a text (task 10b)
  if (h.get("drop")) return { forestRoom: "drop", client: null, drop: h.get("drop") };
  return { forestRoom: "forest", client: h.get("client"), room: h.get("room") || "home", account: h.get("account") };
};
function sizes() {
  const phone = innerWidth <= 760;
  const width = Math.round(Math.min(1120, innerWidth - (phone ? 24 : 72 + 64)));
  return { phone, width, height: Math.round(width * (phone ? 1.9 : 0.69)) };
}

async function api(query = "", body = null) {
  const s = await session();
  if (!s) return { status: 401, data: { need: "signin" } };
  const res = await fetch(`/api/forest${query}`, body
    ? { method: "POST", headers: { authorization: `Bearer ${s.access_token}`, "content-type": "application/json" }, body: JSON.stringify(body) }
    : { headers: { authorization: `Bearer ${s.access_token}` } });
  let data = {};
  try { data = await res.json(); } catch { /* a page, not JSON */ }
  return { status: res.status, data };
}

function draw() {
  only(null);
  const { client, room } = here();
  if (client && viewing) {
    $("#app").innerHTML = `<div class="is-viewing">${viewingStrip(viewing.business)}${ownerPage(viewing.view, { room: viewing.view.account ? "account" : room, ...sizes() })}</div>`;
    const plan = $("[data-plan]");
    if (plan) plan.innerHTML = `<p class="ow-tag">THEIR PLAN</p><p class="ow-note">Their card and plan are in Stripe.</p>`;
    for (const el of $("#app").querySelectorAll(".ow-main :is(button, input, select, textarea)")) el.disabled = true;
    document.title = `Viewing as ${viewing.business} · Forest`;
    return;
  }
  const { forestRoom } = here();
  if (forestRoom === "caller") { drawCaller(); return; }
  if (forestRoom === "demo" || forestRoom === "present") { drawDemo(); return; }
  if (forestRoom !== "forest") {
    $("#app").innerHTML = forestPage(view, { ...sizes(), room: forestRoom, money: rooms.money, learning: rooms.learning, log: rooms.activity });
    document.title = `${{ money: "Money", learning: "Learning", activity: "Every action" }[forestRoom]} · Forest`;
    return;
  }
  if (!view) return;
  $("#app").innerHTML = forestPage(view, { ...sizes(), push: pushState });
  if (pushState === undefined) loadPush();
  if (query) { const f = $("[data-forest-search]"); if (f) f.value = query; filter(); }
  document.title = "The Forest · Hubricon";
}

async function open({ quiet = false } = {}) {
  const { client, account, forestRoom, demo, meet, drop } = here();
  if (forestRoom === "demo" || forestRoom === "present") return openDemo(demo);
  if (forestRoom === "meet") return openMeetBooked(meet);
  if (forestRoom === "drop") return openDropped(drop);
  const q = client ? `?client=${encodeURIComponent(client)}${account ? `&account=${encodeURIComponent(account)}` : ""}`
    : forestRoom === "activity" ? `?room=activity&q=${encodeURIComponent(logQ)}` : forestRoom !== "forest" ? `?room=${forestRoom}` : "";
  if (!client && forestRoom !== "forest" && !quiet) draw();   // the room's frame at once, its figures as they come
  const { status, data } = await api(q);
  if (status === 401 && data.need === "code") return quiet ? null : askForCode();
  if (status === 401) return quiet ? null : only("signin");
  if (status === 403) return only("closed");
  if (status !== 200) {
    if (quiet) return null;
    only("signin");
    $("#signin-said").textContent = data.say ?? "The Forest didn't open. Try again in a minute.";
    return null;
  }
  if (client) viewing = { ...data.viewing, view: data.view };
  else if (forestRoom !== "forest") {
    const got = data.money ?? data.learning ?? data.log ?? data.caller;
    if (quiet && JSON.stringify(rooms[forestRoom]) === JSON.stringify(got)) return null;
    rooms[forestRoom] = got;
  } else {
    // a refresh that changed nothing leaves the page as it is
    if (quiet && view && JSON.stringify(view) === JSON.stringify(data.view) && $(".fo")) return null;
    view = data.view; viewing = null;
  }
  draw();
}

// a tree, an alert or a name opens the client; inside their screens, their own links stay inside them
document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a[href^='#']");
  if (!a) return;
  if (a.hasAttribute("data-forest-home")) { e.preventDefault(); history.pushState(null, "", location.pathname); viewing = null; draw(); open({ quiet: true }); return; }
  const { client } = here();
  const href = a.getAttribute("href");
  if (client && !href.startsWith("#client=") && a.closest(".is-viewing")) {
    e.preventDefault();
    const target = href.slice(1);
    location.hash = target.startsWith("account=")
      ? `client=${encodeURIComponent(client)}&room=account&${target}`
      : `client=${encodeURIComponent(client)}&room=${encodeURIComponent(target || "home")}`;
  }
});
addEventListener("hashchange", () => open());

// the activity log's search asks the server, which searches the last 30 days of every client's
document.addEventListener("submit", (e) => {
  if (!e.target.matches("[data-log-search]")) return;
  e.preventDefault();
  logQ = new FormData(e.target).get("q") ?? "";
  rooms.activity = null;
  open();
});
addEventListener("keydown", (e) => { if (e.key === "Escape" && here().client) { history.pushState(null, "", location.pathname); viewing = null; draw(); } });
addEventListener("resize", () => draw());

// ── this device's alerts: asked of the browser once, kept across redraws ──
let pushKey, pushState;   // the server's VAPID key (null: push is off there), and what this browser said
const pushable = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const iphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone();
function keyBytes(b64) {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
function showPush(said = "") {
  const box = $("[data-push]");
  if (!box) return;
  box.hidden = !pushState;
  box.innerHTML = pushState ? pushPanel(pushState) : "";
  const out = $("[data-push-said]");
  if (out) out.textContent = said;
}
async function loadPush() {
  pushState = null;
  if (pushKey === undefined) {
    const { status, data } = await api("?push=1");
    pushKey = status === 200 ? data.key ?? null : null;
  }
  if (!pushKey) return;
  if (!pushable()) pushState = iphone() ? "iphone" : "unsupported";
  else if (Notification.permission === "denied") pushState = "blocked";
  else {
    const reg = await navigator.serviceWorker.ready;
    pushState = (await reg.pushManager.getSubscription()) ? "on" : "off";
  }
  showPush();
}
async function pushDo(on, button) {
  if (button) button.disabled = true;
  try {
    const reg = await navigator.serviceWorker.ready;
    if (on) {
      if ((await Notification.requestPermission()) !== "granted") { await loadPush(); return; }
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(pushKey) });
      const { status, data } = await api("", { push: { subscription: sub.toJSON(), device: navigator.userAgentData?.platform || navigator.platform || "" } });
      if (status !== 200) { await sub.unsubscribe(); await loadPush(); showPush(data.say ?? "Alerts didn't turn on. Try it again."); return; }
      await loadPush();
      showPush("Done. The next one reaches this device.");
    } else {
      const sub = await reg.pushManager.getSubscription();
      if (sub) { await api("", { push: { off: sub.endpoint } }); await sub.unsubscribe(); }
      await loadPush();
      showPush("Alerts are off here. With no device on, they come to your email.");
    }
  } catch {
    await loadPush().catch(() => {});
    showPush("Alerts didn't change. Try it again.");
  }
}
document.addEventListener("click", (e) => {
  const on = e.target.closest?.("[data-push-on]"), off = e.target.closest?.("[data-push-off]");
  if (on) pushDo(true, on);
  else if (off) pushDo(false, off);
});

// past 60 trees the forest gains a search field: it hides the trees whose names don't match, and
// keeps doing so across the 30-second refresh
let query = "";
function filter() {
  const q = query.trim().toLowerCase();
  for (const t of document.querySelectorAll(".fo-tree")) t.classList.toggle("is-hidden", Boolean(q) && !t.getAttribute("aria-label").toLowerCase().includes(q));
}
document.addEventListener("input", (e) => {
  if (!e.target.matches("[data-forest-search]")) return;
  query = e.target.value;
  filter();
});

// live: asked again every 30 seconds while the page is in view, and at once when it comes back
// (never the caller's: a redraw mid-call would move the words Hagen is reading)
setInterval(() => { if (document.visibilityState === "visible" && !here().client && !["activity", "caller", "demo", "present"].includes(here().forestRoom)) open({ quiet: true }); }, EVERY_MS);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !["caller", "demo", "present"].includes(here().forestRoom)) open({ quiet: true }); });


// ── the caller (task 9b) ──
// what the browser holds for the call in progress; an outcome sends it with the call and starts afresh
const fresh = () => ({ step: 0, view: "script", objection: null, hit: [], okToText: false, panel: null, search: "", newObjection: null, said: cui?.said ?? "" });
let cui = null;
cui = fresh();
let unsaved = [];   // calls that didn't reach the server, sent again with the next

// the block timer: 50 minutes on, 10 off, kept on this device for the day
const BLOCK_KEY = "hubricon_caller_block";
const today = () => new Date().toLocaleDateString("en-CA");
const blockOf = () => { try { const b = JSON.parse(localStorage.getItem(BLOCK_KEY)); return b?.day === today() ? b : null; } catch { return null; } };
function timer() {
  const b = blockOf();
  if (!b) return { mode: "idle", label: `${BLOCK_ON_MIN}:00`, block: null };
  const gone = (Date.now() - b.start) / 1000, on = BLOCK_ON_MIN * 60, off = BLOCK_OFF_MIN * 60;
  const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
  if (gone < on) return { mode: "on", label: mmss(on - gone), block: b.n };
  if (gone < on + off) return { mode: "off", label: mmss(on + off - gone), block: b.n };
  return { mode: "idle", label: `${BLOCK_ON_MIN}:00`, block: b.n };
}
function startBlock() {
  const b = blockOf();
  try { localStorage.setItem(BLOCK_KEY, JSON.stringify({ day: today(), n: (b?.n ?? 0) + 1, start: Date.now() })); } catch { /* private mode */ }
  tick();
}
function tick() {
  const t = timer(), el = $("[data-timer]"), say = $("[data-timer-say]");
  if (!el) return;
  el.textContent = t.label;
  el.className = `cl-timer is-${t.mode}`;
  if (say) say.textContent = t.mode === "off" ? "BREAK" : t.block ? `BLOCK ${t.block}` : "START A BLOCK";
}
setInterval(tick, 1000);

function drawCaller(focus) {
  const note = $("[data-note]")?.value ?? "";
  $("#app").innerHTML = forestPage(view, { ...sizes(), room: "caller", caller: rooms.caller, callerUi: { ...cui, timer: timer() } });
  const n = $("[data-note]");
  if (n) n.value = note;
  if (focus) { const el = $(focus); if (el) { el.focus(); if (el.setSelectionRange && el.type !== "datetime-local") el.setSelectionRange(el.value.length, el.value.length); } }
  document.title = rooms.caller?.lead ? `${rooms.caller.lead.first ?? rooms.caller.lead.business} · Caller` : "Caller · Forest";
}

async function record(outcome, extra = {}) {
  const st = rooms.caller, lead = st?.lead;
  if (!lead) return;
  const t = timer();
  const call = { lead: lead.id, outcome, step: cui.step, objections: cui.hit, newObjection: cui.newObjection, note: $("[data-note]")?.value ?? "",
    block: t.block, okToText: cui.okToText, ...extra };
  // the next lead at once, its note empty; the save runs behind it
  const said = `${lead.first ?? lead.business}: ${{ no_answer: "no answer", voicemail: "voicemail left", wrong_number: "wrong number", not_interested: "not interested", callback: "callback set", meet_booked: "Meet booked", dnc: "on the do-not-call list" }[outcome]}.`;
  rooms.caller = { ...st, lead: st.upcoming, upcoming: null, closed: st.upcoming ? null : "Reading the next lead." };
  cui = { ...fresh(), said };
  const n = $("[data-note]"); if (n) n.value = "";
  drawCaller();
  const queue = [...unsaved, call];
  unsaved = [];
  let last = null;
  for (const c of queue) {
    const { status, data } = await api("", { call: c });
    if (status === 200) last = data.caller;
    else if (status === 404 || status === 422) cui.said = data.say ?? "That call wasn't saved.";
    else unsaved.push(c);
  }
  if (unsaved.length) cui.said = `${unsaved.length === 1 ? "One call hasn't" : `${unsaved.length} calls haven't`} saved yet. It goes with the next.`;
  if (last) {
    const shown = rooms.caller.lead;
    // the lead on screen stays on screen; what the server says comes after it
    if (!shown || last.lead?.id === shown.id) rooms.caller = last;
    else rooms.caller = { ...last, lead: shown, upcoming: last.lead?.id === shown.id ? last.upcoming : last.lead };
  }
  drawCaller();
}

// Meet booked: the time from the two the close offers (or another), the owner's email if given, then the invite,
// the text and the demo on screen until Enter; this one waits for the save, since what it shows comes back with it
function openMeet() {
  cui.panel = "meet";
  cui.times = meetTimes(new Date(), rooms.caller.lead.tz || "America/Chicago");
  drawCaller("[data-meet-email]");
}
async function book(at) {
  const lead = rooms.caller?.lead;
  if (!lead) return;
  const email = $("[data-meet-email]")?.value?.trim() ?? "";
  const call = { lead: lead.id, outcome: "meet_booked", step: cui.step, objections: cui.hit, newObjection: cui.newObjection, note: $("[data-note]")?.value ?? "",
    block: timer().block, okToText: cui.okToText, meet: { at, email } };
  cui.said = "Booking…";
  drawCaller();
  const { status, data } = await api("", { call });
  if (status === 200 && data.booked) {
    rooms.caller = data.caller;
    cui = { ...fresh(), booked: data.booked, said: "" };
  } else cui.said = data.say ?? "That Meet didn't save. Try it again.";
  drawCaller();
}

// ── the demo (task 9c): Henderson Supply's sample screens, read-only, with the prospect's name and city ──
let sample = null, demoState = null;
/** A booked Meet from Hagen's alert: the caller's booked panel, with the invite, the text and the demo. */
async function openMeetBooked(id) {
  const { status, data } = await api(`?meet=${encodeURIComponent(id)}`);
  if (status === 401 && data.need === "code") return askForCode();
  if (status === 401) return only("signin");
  if (status !== 200) { location.hash = "caller"; return; }
  cui.booked = data.booked;
  location.hash = "caller";
}

/** A file dropped on /start, from Hagen's alert: the range and the follow-up prepared for him to text. */
async function openDropped(id) {
  const { status, data } = await api(`?drop=${encodeURIComponent(id)}`);
  if (status === 401 && data.need === "code") return askForCode();
  if (status === 401) return only("signin");
  if (status !== 200) { location.hash = "caller"; return; }
  cui.dropped = data.dropped;
  location.hash = "caller";
}

async function openDemo(id) {
  if (!demoState || demoState.id !== id) {
    demoState = null;
    drawDemo();
    const [{ status, data }, screens] = await Promise.all([api(`?demo=${encodeURIComponent(id)}`), sample ?? fetch("/assets/demo-henderson.json").then((r) => r.json())]);
    sample = screens;
    if (status === 401 && data.need === "code") return askForCode();
    if (status === 401) return only("signin");
    if (status !== 200) { demoState = { id, say: data.say ?? "That demo didn't open." }; return drawDemo(); }
    const view = personalise(sample, data.demo);
    demoState = { id, who: data.demo, view, figures: figuresFor(data.demo, view.demo?.found ?? null) };
    joinTalk(id);
  }
  drawDemo();
}

// ── demo mode (task 10d): the demo window Hagen shares and the presenter window he keeps to himself move
// together, one beat per arrow key, over a channel between the two windows of this browser. Where the
// talk stands (the beat, when its step began, the answers typed) is kept on this device, so a window
// opened late or reloaded picks it up; the answers reach the Forest only when he saves them.
let talk = null, channel = null, glided = -1;
const TALK_KEY = (id) => `hubricon_demo_${id}`;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
function joinTalk(id) {
  try { talk = JSON.parse(localStorage.getItem(TALK_KEY(id))); } catch { talk = null; }
  if (!talk || !Number.isInteger(talk.pos)) talk = { pos: 0, startedAt: Date.now(), answers: {}, saved: "" };
  channel?.close();
  channel = "BroadcastChannel" in window ? new BroadcastChannel(TALK_KEY(id)) : null;
  if (channel) channel.onmessage = (e) => { talk = e.data; drawDemo({ quiet: true }); };
}
function share({ redraw = true } = {}) {
  try { localStorage.setItem(TALK_KEY(demoState.id), JSON.stringify(talk)); } catch { /* private mode */ }
  channel?.postMessage(talk);
  if (redraw) drawDemo();
}
function stepBy(by) {
  if (!talk) return;
  const pos = move(talk.pos, by);
  if (pos === talk.pos) return;
  if (BEATS[pos].step !== BEATS[talk.pos].step) talk.startedAt = Date.now();
  talk.pos = pos;
  share();
}
const demoCtx = () => ({ view: demoState.view, answers: talk.answers, figures: demoState.figures, saved: talk.saved, left: leftSay(talk.pos, talk.startedAt), ...sizes() });

function drawDemo({ quiet = false } = {}) {
  only(null);
  if (!demoState || demoState.say) { $("#app").innerHTML = `<p class="fo-quiet fo-demo-wait">${demoState?.say ?? "Opening the demo."}</p>`; return; }
  const { room, forestRoom } = here();
  const v = demoState.view;
  if (forestRoom === "present") {
    // the strip keeps the field being typed in: only the lines that depend on the answers change under it
    if (quiet && $("[data-discovery]")?.contains(document.activeElement)) {
      $("[data-say]").textContent = sayFor(talk.pos, talk.answers, demoState.figures);
      return;
    }
    $("#app").innerHTML = presenterStrip(talk.pos, demoCtx());
    document.title = `Presenter · ${v.sample.business}`;
    return;
  }
  if (room !== "home") {
    // a room Hagen opened from the rail: the owner app as it is, as in task 9c
    const tag = `<p class="fo-demo-tag" aria-label="Sample data">SAMPLE DATA${v.sample.city ? ` · ${v.sample.city.replace(/[<>&"]/g, "")}` : ""}</p>`;
    $("#app").innerHTML = `<div class="is-viewing is-demo">${tag}${ownerPage(v, { room, ...sizes() })}</div>`;
  } else {
    $("#app").innerHTML = demoStage(talk.pos, demoCtx());
    glide();
    // the rosette is drawn whole; with motion allowed, its blue thread is wound in after the ink
    if (!quiet) $("[data-rosette]")?.classList.add("is-live");
  }
  for (const el of $("#app").querySelectorAll(".ow-main :is(button, input, select, textarea)")) el.disabled = true;
  document.title = `${v.sample.business} · Hubricon`;
}
/** The reveal's second beat: the camera glides from the whole tree to the frayed branch, once per arrival. */
function glide() {
  const fig = $("[data-glide]");
  if (!fig) { glided = -1; return; }
  const svg = fig.querySelector("svg"), to = fig.dataset.to?.split(" ").map(Number);
  if (!svg || !to) return;
  if (calm || glided === talk.pos) { svg.setAttribute("viewBox", to.join(" ")); return; }
  glided = talk.pos;
  const from = [0, 0, Number(fig.dataset.w), Number(fig.dataset.h)], t0 = performance.now(), MS = 1400;
  svg.setAttribute("viewBox", from.join(" "));
  const step = (now) => {
    const u = Math.min(1, (now - t0) / MS), e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
    svg.setAttribute("viewBox", from.map((a, i) => Math.round((a + (to[i] - a) * e) * 10) / 10).join(" "));
    if (u < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// the presenter's typing reaches the shared screen as it is typed, and its clock ticks
document.addEventListener("input", (e) => {
  if (here().forestRoom !== "present" || !e.target.matches?.("[data-answer]") || !talk) return;
  talk.answers = { ...talk.answers, [e.target.name]: e.target.value };
  talk.saved = "";
  share({ redraw: false });
  $("[data-say]").textContent = sayFor(talk.pos, talk.answers, demoState.figures);
});
setInterval(() => { const el = $("[data-left]"); if (el && talk && here().forestRoom === "present") el.textContent = leftSay(talk.pos, talk.startedAt); }, 15000);
document.addEventListener("click", async (e) => {
  const { forestRoom } = here();
  if (forestRoom === "present") {
    const by = e.target.closest?.("[data-step-by]");
    if (by) { stepBy(Number(by.dataset.stepBy)); return; }
    if (!e.target.closest?.("[data-save-answers]") || !talk) return;
    const answers = answersOf(talk.answers);
    if (!answers.length) { $("[data-saved]").textContent = "Type an answer first."; return; }
    $("[data-saved]").textContent = "Saving.";
    const { status, data } = await api("", { demoDone: { meet: demoState.id, answers } });
    talk.saved = status === 200 ? `Saved ${data.saved} answers to the Forest's learning room.` : (data.say ?? "That didn't save. Try it again.");
    share({ redraw: false });
    $("[data-saved]").textContent = talk.saved;
    return;
  }
  if (forestRoom !== "demo") return;
  const a = e.target.closest?.(".is-demo a[href^='#']");
  if (!a) return;
  e.preventDefault();
  const target = a.getAttribute("href").slice(1);
  const room = target && !target.includes("=") ? target : "home";
  location.hash = `demo=${encodeURIComponent(here().demo)}&room=${encodeURIComponent(room)}`;
});
// arrow keys (and a clicker's page keys) move between the steps in either window, never while typing
addEventListener("keydown", (e) => {
  if (!["demo", "present"].includes(here().forestRoom) || !talk || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
  const by = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key];
  if (!by) return;
  e.preventDefault();
  stepBy(by);
});

const typing = (el) => el?.matches?.("input:not([type=checkbox]), textarea, select");
const tomorrowNine = () => {
  const d = new Date();
  do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6);
  d.setHours(9, 0, 0, 0);
  return d;
};

addEventListener("keydown", (e) => {
  if (here().forestRoom !== "caller" || !rooms.caller || e.metaKey || e.ctrlKey || e.altKey) return;
  if (cui.view === "settings") { if (e.key === "Escape") { cui.view = "script"; drawCaller(); } return; }
  if (cui.booked || cui.dropped) {
    if (e.key === "Enter" && !typing(e.target)) { e.preventDefault(); cui = fresh(); drawCaller(); }
    return;
  }
  if (!rooms.caller.lead) return;
  const k = e.key;
  if (typing(e.target)) {
    if (k === "Escape") { e.target.blur(); if (cui.panel) { cui.panel = null; drawCaller(); } }
    return;
  }
  const take = () => e.preventDefault();
  if (cui.panel === "callback") {
    if (k === "1") { take(); record("callback", { callbackAt: new Date(Date.now() + 2 * 3600e3).toISOString() }); }
    else if (k === "2") { take(); record("callback", { callbackAt: tomorrowNine().toISOString() }); }
    else if (k === "3") { take(); $("[data-callback-at]")?.focus(); }
    else if (k === "Escape") { take(); cui.panel = null; drawCaller(); }
    return;
  }
  if (cui.panel === "meet") {
    if (k === "1" || k === "2") { take(); const t = cui.times?.[Number(k) - 1]; if (t) book(t.at); }
    else if (k === "3") { take(); $("[data-meet-at]")?.focus(); }
    else if (k === "Escape") { take(); cui.panel = null; drawCaller(); }
    return;
  }
  if (cui.panel === "dnc") {
    if (k === "0") { take(); record("dnc"); }
    else if (k === "Escape") { take(); cui.panel = null; drawCaller(); }
    return;
  }
  const steps = rooms.caller.lead.script.steps.length;
  if (k === "Enter") { take(); if (timer().mode !== "on") startBlock(); $("[data-call]")?.click(); }
  else if (k === " " || k === "ArrowRight" || k === "ArrowDown") { take(); cui.view = "script"; cui.step = Math.min(steps - 1, cui.step + 1); drawCaller(); }
  else if (k === "ArrowLeft" || k === "ArrowUp") { take(); cui.view = "script"; cui.step = Math.max(0, cui.step - 1); drawCaller(); }
  else if (k === "Escape") { take(); cui.view = "script"; cui.panel = null; drawCaller(); }
  else if (k === "/") { take(); drawCaller("[data-obj-search]"); }
  else if (k === "+") { take(); cui.panel = "newObjection"; drawCaller("[data-new-objection]"); }
  else if (k === "x") { take(); cui.okToText = !cui.okToText; drawCaller(); }
  else if (k === "v" || k === "r" || k === "p") { take(); cui.view = { v: "voicemail", r: "calledBack", p: "gatekeeper" }[k]; drawCaller(); }
  else if (OBJECTIONS.some((o) => o.key === k)) { take(); openObjection(k); }
  else if (["1", "2", "3"].includes(k)) { take(); record({ 1: "no_answer", 2: "voicemail", 3: "wrong_number" }[k]); }
  else if (k === "6") { take(); openMeet(); }
  else if (k === "4") { take(); cui.panel = "referral"; drawCaller("[data-referral-name]"); }
  else if (k === "5") { take(); cui.panel = "callback"; drawCaller(); }
  else if (k === "0") { take(); cui.panel = "dnc"; drawCaller(); }
});
function openObjection(key) {
  cui.view = "objection"; cui.objection = key;
  if (!cui.hit.includes(key)) cui.hit = [...cui.hit, key];
  drawCaller();
}

document.addEventListener("click", (e) => {
  if (here().forestRoom !== "caller") return;
  const el = e.target.closest?.("[data-outcome], [data-objection], [data-back], [data-cancel], [data-timer], [data-new-objection-open], [data-callback], [data-caller-settings], [data-ok-to-text], [data-booked-next], [data-copy-message]");
  if (!el) return;
  if (el.matches("[data-booked-next]")) { cui = fresh(); drawCaller(); return; }
  if (el.matches("[data-copy-message]")) {
    navigator.clipboard?.writeText((cui.booked ?? cui.dropped)?.message?.text ?? "").then(() => { el.textContent = "Copied"; }, () => { el.textContent = "Select the text and copy it"; });
    return;
  }
  if (el.matches("[data-ok-to-text]")) { cui.okToText = el.checked; return; }
  if (el.matches("[data-timer]")) { startBlock(); return; }
  if (el.matches("[data-caller-settings]")) { cui.view = "settings"; drawCaller(); return; }
  if (el.matches("[data-back], [data-cancel]")) { cui.view = "script"; cui.panel = null; drawCaller(); return; }
  if (el.matches("[data-new-objection-open]")) { cui.panel = "newObjection"; drawCaller("[data-new-objection]"); return; }
  if (el.matches("[data-objection]")) { openObjection(el.dataset.objection); return; }
  if (el.matches("[data-callback]")) { record("callback", { callbackAt: (el.dataset.callback === "2h" ? new Date(Date.now() + 2 * 3600e3) : tomorrowNine()).toISOString() }); return; }
  const outcome = el.dataset.outcome;
  if (outcome === "not_interested") { cui.panel = "referral"; drawCaller("[data-referral-name]"); }
  else if (outcome === "callback") { cui.panel = "callback"; drawCaller(); }
  else if (outcome === "meet_booked") openMeet();
  else if (outcome === "dnc" && cui.panel !== "dnc") { cui.panel = "dnc"; drawCaller(); }
  else record(outcome);
});

document.addEventListener("submit", async (e) => {
  if (here().forestRoom !== "caller") return;
  const f = e.target;
  if (f.matches("[data-referral-form]")) {
    e.preventDefault();
    const name = $("[data-referral-name]").value.trim(), phone = $("[data-referral-phone]").value.trim();
    record("not_interested", name ? { referral: { name, phone } } : {});
  } else if (f.matches("[data-callback-form]")) {
    e.preventDefault();
    const at = $("[data-callback-at]").value;
    if (at) record("callback", { callbackAt: new Date(at).toISOString() });
  } else if (f.matches("[data-meet-form]")) {
    e.preventDefault();
    const pick = e.submitter?.value;
    const at = !pick || pick === "pick" ? $("[data-meet-at]").value && new Date($("[data-meet-at]").value).toISOString() : pick;
    if (at) book(at);
    else { cui.said = "Pick a time for the Meet."; drawCaller("[data-meet-at]"); }
  } else if (f.matches("[data-new-objection-form]")) {
    e.preventDefault();
    const said = $("[data-new-objection]").value.trim();
    cui.newObjection = said || null;
    cui.panel = null;
    cui.said = said ? "Logged with this call. Choose its outcome when it ends." : "";
    drawCaller();
  } else if (f.matches("[data-settings-form]")) {
    e.preventDefault();
    const d = new FormData(f);
    const { status, data } = await api("", { callerSettings: { callbackNumber: d.get("callbackNumber") ?? "", meetLink: d.get("meetLink") ?? "", clientsLine: d.get("clientsLine") === "on" } });
    if (status === 200) { const r = await api("?room=caller"); if (r.status === 200) rooms.caller = r.data.caller; cui.settingsSaid = "Saved."; }
    else cui.settingsSaid = data.say ?? "That didn't save. Try it again.";
    drawCaller();
  }
});

document.addEventListener("input", (e) => {
  if (!e.target.matches?.("[data-obj-search]")) return;
  cui.search = e.target.value;
  drawCaller("[data-obj-search]");
});
document.addEventListener("keydown", (e) => {
  // Enter in the objections' search opens the first match
  if (!e.target.matches?.("[data-obj-search]") || e.key !== "Enter") return;
  e.preventDefault();
  const first = $("[data-objection]");
  e.target.blur();
  if (first) openObjection(first.dataset.objection);
});

if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => { /* it installs without it, only not as an app */ });
open();
