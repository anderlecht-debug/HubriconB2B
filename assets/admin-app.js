// Hagen's private page in the browser (/admin): he signs in with Hubricon's own sign-in (a passkey, assets/sign-in.js;
// the session is a cookie this script never sees), and /api/admin is asked again every 30 seconds while the page is in
// view, so it updates without a refresh. A client opens their own screens, read-only, with "Viewing as" across the
// top. At the foot of the alerts, this device's push alerts go on and off. #caller is the calls room: the keys below
// run a call without the mouse, and an outcome loads the next lead at once while it saves. #meet=<Meet> opens one
// booked demo: the invite, the text to send and the demo, which lives at /demo?meet=<Meet> (assets/demo-app.js).
import { adminPage, pushPanel, viewingStrip } from "/lib/admin_page.js";
import { BLOCK_OFF_MIN, BLOCK_ON_MIN, OBJECTIONS } from "/lib/caller.js";
import { meetTimes } from "/lib/meet.js";
import { ownerPage } from "/lib/owner_page.js";
import { PART, readMakers } from "/lib/team.js";
import { WORDS } from "/lib/sign_in.js";
import { adminApi as api } from "/assets/admin-api.js";
import { mountSignIn, signOut } from "/assets/sign-in.js";

const EVERY_MS = 30000;
const $ = (s, el = document) => el.querySelector(s);

// ── signing in, and a sign-in that isn't Hagen's ──
const signin = mountSignIn({ onSignedIn: () => open() });
function only(id, said = "") {
  if (id === "signin") signin.show(said); else signin.hide();
  $("#closed").hidden = id !== "closed";
  if (id) { $("#app").innerHTML = ""; document.title = "Hubricon"; }
}
document.addEventListener("click", async (e) => {
  if (!e.target.closest?.("[data-sign-out]")) return;
  view = null; viewing = null;
  for (const k of ROOMS) rooms[k] = null;
  await signOut();
  history.replaceState(null, "", location.pathname);
  only("signin", WORDS.signedOut);
});
// the menu closes on a click anywhere else
document.addEventListener("click", (e) => { const m = $("[data-menu][open]"); if (m && !m.contains(e.target)) m.open = false; });

// ── the rooms, and a client's own screens ──
let tui = {};   // the teams room: the team being changed, the last thing said, a list being added
let view = null, viewing = null, one = {};   // one: the Meet or the dropped file open in the demos room
const rooms = { money: null, demos: null, argo: null, activity: null, caller: null, teams: null };
const ROOMS = Object.keys(rooms);
const NAMES = { money: "Money", demos: "Demos", argo: "Argo", teams: "Teams", activity: "Every action" };
let logQ = "";
// #money, #demos, #caller, #argo or #activity for the page's own rooms; #meet=<Meet> or #drop=<event> for one of them,
// from an alert or the demos; #client=<id>, with &room=<room> and &account=<name>, while Hagen moves through a client's screens
const here = () => {
  const raw = location.hash.slice(1);
  if (ROOMS.includes(raw)) return { roomKey: raw, client: null };
  const h = new URLSearchParams(raw);
  if (h.get("meet")) return { roomKey: "demos", client: null, meet: h.get("meet") };
  if (h.get("drop")) return { roomKey: "demos", client: null, drop: h.get("drop") };
  return { roomKey: "clients", client: h.get("client"), room: h.get("room") || "home", account: h.get("account") };
};
function sizes() {
  const phone = innerWidth <= 760;
  const width = Math.round(Math.min(1280, innerWidth - (phone ? 24 : 40)));
  return { phone, width, height: Math.round(width * (phone ? 1.9 : 0.69)) };
}

function draw() {
  only(null);
  const { client, room, roomKey } = here();
  if (client) {
    if (!viewing) return;
    $("#app").innerHTML = `<div class="is-viewing">${viewingStrip(viewing.business)}${ownerPage(viewing.view, { room: viewing.view.account ? "account" : room, ...sizes() })}</div>`;
    const plan = $("[data-plan]");
    if (plan) plan.innerHTML = `<p class="ow-tag">THEIR PLAN</p><p class="ow-note">Their card and plan are in Stripe.</p>`;
    for (const el of $("#app").querySelectorAll(".ow-main :is(button, input, select, textarea)")) el.disabled = true;
    document.title = `Viewing as ${viewing.business} · Hubricon`;
    return;
  }
  if (roomKey === "caller") { drawCaller(); return; }
  if (roomKey !== "clients") {
    $("#app").innerHTML = adminPage(view, { ...sizes(), room: roomKey, money: rooms.money, demos: rooms.demos, argo: rooms.argo, teams: rooms.teams, teamsUi: tui, log: rooms.activity, ...one });
    document.title = `${one.booked?.meet.business ?? NAMES[roomKey]} · Hubricon`;
    return;
  }
  if (!view) return;
  $("#app").innerHTML = adminPage(view, { ...sizes(), push: pushState });
  if (pushState === undefined) loadPush();
  if (query) { const f = $("[data-client-search]"); if (f) f.value = query; filter(); }
  document.title = "Clients · Hubricon";
}

async function open({ quiet = false } = {}) {
  const { client, account, roomKey, meet, drop } = here();
  const q = client ? `?client=${encodeURIComponent(client)}${account ? `&account=${encodeURIComponent(account)}` : ""}`
    : meet ? `?meet=${encodeURIComponent(meet)}` : drop ? `?drop=${encodeURIComponent(drop)}`
    : roomKey === "activity" ? `?room=activity&q=${encodeURIComponent(logQ)}` : roomKey !== "clients" ? `?room=${roomKey}` : "";
  if (!quiet) one = {};
  if (!client && roomKey !== "clients" && !quiet) draw();   // the room's frame at once, its figures as they come
  const asked = location.hash;
  const { status, data } = await api(q);
  if (asked !== location.hash) return null;   // he moved on while it was read
  if (status === 401) return only("signin");
  if (status === 403) return only("closed");
  if (status === 404 && (meet || drop)) { location.hash = "demos"; return null; }
  if (status !== 200) {
    if (quiet) return null;
    only(null);
    $("#app").innerHTML = `<p class="hq-quiet hq-b" role="status"></p>`;
    $("#app p").textContent = data.say ?? "This page didn't open. Try again in a minute.";
    return null;
  }
  if (client) viewing = { ...data.viewing, view: data.view };
  else if (meet) one = { booked: data.booked };
  else if (drop) one = { dropped: data.dropped };
  else if (roomKey !== "clients") {
    const got = data.money ?? data.demos ?? data.argo ?? data.log ?? data.caller ?? data.teams;
    if (quiet && JSON.stringify(rooms[roomKey]) === JSON.stringify(got)) return null;
    rooms[roomKey] = got;
  } else {
    // a refresh that changed nothing leaves the page as it is
    if (quiet && view && JSON.stringify(view) === JSON.stringify(data.view) && $(".hq")) return null;
    view = data.view; viewing = null;
  }
  draw();
}

// a name or an alert opens the client; inside their screens, their own links stay inside them
document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a[href^='#']");
  if (!a) return;
  if (a.hasAttribute("data-admin-home")) { e.preventDefault(); home(); return; }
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
function home() {
  history.pushState(null, "", location.pathname);
  viewing = null; one = {};
  draw();
  open({ quiet: Boolean(view) });
}
// the back button leaves a client's screens or a room without a hash to change to
addEventListener("popstate", () => { if (!location.hash) { viewing = null; one = {}; draw(); open({ quiet: Boolean(view) }); } });
addEventListener("hashchange", () => { if (location.hash) open(); });

// the activity log's search asks the server, which searches the last 30 days of every client's
document.addEventListener("submit", (e) => {
  if (!e.target.matches("[data-log-search]")) return;
  e.preventDefault();
  logQ = new FormData(e.target).get("q") ?? "";
  rooms.activity = null;
  open();
});
addEventListener("keydown", (e) => { if (e.key === "Escape" && here().client) home(); });
addEventListener("resize", () => { if ($("#app").firstElementChild) draw(); });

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

// past twenty clients their table gains a search field: it hides the names that don't match, and keeps doing so
// across the 30-second refresh
let query = "";
function filter() {
  const q = query.trim().toLowerCase();
  for (const r of document.querySelectorAll("tr[data-client]")) r.classList.toggle("is-hidden", Boolean(q) && !r.querySelector("th").textContent.toLowerCase().includes(q));
}
document.addEventListener("input", (e) => {
  if (!e.target.matches("[data-client-search]")) return;
  query = e.target.value;
  filter();
});

// live: asked again every 30 seconds while the page is in view, and at once when it comes back; never the calls room
// (a redraw mid-call would move the words being read), the log being searched, or a sign-in in progress
const live = () => document.visibilityState === "visible" && $("#app").firstElementChild && !here().client && !here().meet && !here().drop && !["activity", "caller"].includes(here().roomKey)
  && !(here().roomKey === "teams" && (tui.adding || tui.edit || $("[data-team-form]")?.contains(document.activeElement) || $("#tm-names")?.value));
setInterval(() => { if (live()) open({ quiet: true }); }, EVERY_MS);
document.addEventListener("visibilitychange", () => { if (live()) open({ quiet: true }); });

// ── the teams room: a team made or changed, the lead's link, and the state lists ──
function teamsSay(said) { tui.said = said; if (here().roomKey === "teams") draw(); }
async function teamsDo(body, said) {
  const { status, data } = await api("", body);
  if (status === 401) return only("signin");
  // what was typed stays on the page when it is refused
  if (status !== 200) { const el = $("[data-said]"); if (el) el.textContent = data.say ?? "That didn't save. Try it again."; return; }
  rooms.teams = data.teams; tui = { said };
  teamsSay(said);
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("button");
  if (!b || here().roomKey !== "teams" || !rooms.teams) return;
  const team = rooms.teams.teams.find((t) => t.id === (b.closest("[data-team]")?.dataset.team ?? tui.edit));
  if (b.matches("[data-copy-team-link]")) {
    try { await navigator.clipboard.writeText(team.link); teamsSay(`${team.lead}'s link is copied. Send it to them once: it works every day.`); } catch { prompt("Copy this:", team.link); }
  } else if (b.matches("[data-edit-team]")) { tui = { edit: team.id }; draw(); $("[data-team-card]")?.scrollIntoView({ block: "nearest" }); }
  else if (b.matches("[data-cancel-team]")) { tui = {}; draw(); }
  else if (b.matches("[data-new-link], [data-end-team]")) {
    // pressed twice, so a slip closes nobody's link
    if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = b.matches("[data-end-team]") ? "Press again to stop it" : "Press again: the old link closes"; return; }
    if (b.matches("[data-end-team]")) teamsDo({ teamEnd: team.id }, `${team.name} is stopped, and its links are closed.`);
    else teamsDo({ teamLink: team.id }, `${team.lead} has a new link. The old one is closed.`);
  }
});
document.addEventListener("submit", (e) => {
  if (!e.target.matches("[data-team-form]")) return;
  e.preventDefault();
  const d = new FormData(e.target), id = e.target.dataset.id;
  teamsDo({ team: { ...(id ? { id } : {}), name: d.get("name"), lead: d.get("lead"), states: d.getAll("states"), names: d.get("names")?.trim() ?? "" } },
    id ? "Saved." : `The team is ready. Copy ${d.get("lead")}'s link and send it to them.`);
});
document.addEventListener("change", async (e) => {
  if (!e.target.matches("[data-makers]")) return;
  const files = [...e.target.files];
  let added = 0, all = 0, wrong = "";
  for (const f of files) {
    const { rows, say } = readMakers(await f.text());
    if (say) { wrong = `${f.name}: ${say}`; continue; }
    all += rows.length;
    for (let i = 0; i < rows.length; i += PART) {
      tui = { ...tui, said: "", adding: `${f.name}: ${i.toLocaleString("en-US")} of ${rows.length.toLocaleString("en-US")}. Keep this page open.` };
      if (here().roomKey === "teams") draw();
      const { status, data } = await api("", { makers: rows.slice(i, i + PART) });
      if (status !== 200) { tui = { said: `${data.say ?? "The list stopped part way."} ${added.toLocaleString("en-US")} were added. Add the same file again: it carries on from there.` }; return open(); }
      added += data.added;
    }
  }
  tui = { said: [wrong, all ? `${added.toLocaleString("en-US")} numbers added${all > added ? `; ${(all - added).toLocaleString("en-US")} were here already` : ""}.` : ""].filter(Boolean).join(" ") };
  open();
});

// ── the calls room ──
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
  if (here().roomKey !== "caller") return;   // a save that ends after he has moved to another room
  const note = $("[data-note]")?.value ?? "";
  $("#app").innerHTML = adminPage(view, { ...sizes(), room: "caller", caller: rooms.caller, callerUi: { ...cui, timer: timer() } });
  const n = $("[data-note]");
  if (n) n.value = note;
  if (focus) { const el = $(focus); if (el) { el.focus(); if (["text", "search"].includes(el.type)) el.setSelectionRange(el.value.length, el.value.length); } }
  document.title = rooms.caller?.lead ? `${rooms.caller.lead.first ?? rooms.caller.lead.business} · Calls` : "Calls · Hubricon";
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
  let last = null, out = false;
  for (const c of queue) {
    const { status, data } = await api("", { call: c });
    if (status === 401) out = true;
    if (status === 200) last = data.caller;
    else if (status === 404 || status === 422) cui.said = data.say ?? "That call wasn't saved.";
    else unsaved.push(c);
  }
  if (unsaved.length) cui.said = `${unsaved.length === 1 ? "One call hasn't" : `${unsaved.length} calls haven't`} saved yet. It goes with the next.`;
  // the sitting ran out mid-block: the calls not saved are kept here, and go with the next one after signing in
  if (out) { drawCaller(); return only("signin", "You're signed out. Sign in, and the last call saves with your next."); }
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
  } else if (status === 401) return only("signin", "You're signed out, and that Meet didn't save. Sign in and book it again.");
  else cui.said = data.say ?? "That Meet didn't save. Try it again.";
  drawCaller();
}

const typing = (el) => el?.matches?.("input:not([type=checkbox]), textarea, select");
const tomorrowNine = () => {
  const d = new Date();
  do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6);
  d.setHours(9, 0, 0, 0);
  return d;
};

addEventListener("keydown", (e) => {
  if (here().roomKey !== "caller" || !rooms.caller || e.metaKey || e.ctrlKey || e.altKey) return;
  if (cui.view === "settings") { if (e.key === "Escape") { cui.view = "script"; drawCaller(); } return; }
  if (cui.booked) {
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

// the text to send, on a demo just booked in the calls room or one opened from the demos
document.addEventListener("click", (e) => {
  const el = e.target.closest?.("[data-copy-message]");
  if (!el) return;
  const text = (one.booked ?? one.dropped ?? cui.booked)?.message?.text ?? "";
  navigator.clipboard?.writeText(text).then(() => { el.textContent = "Copied"; }, () => { el.textContent = "Select the text and copy it"; });
});
document.addEventListener("click", (e) => {
  if (here().roomKey !== "caller") return;
  const el = e.target.closest?.("[data-outcome], [data-objection], [data-back], [data-cancel], [data-timer], [data-new-objection-open], [data-callback], [data-caller-settings], [data-ok-to-text], [data-booked-next]");
  if (!el) return;
  if (el.matches("[data-booked-next]")) { cui = fresh(); drawCaller(); return; }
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
  if (here().roomKey !== "caller") return;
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
