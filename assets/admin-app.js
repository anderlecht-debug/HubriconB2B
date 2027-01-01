// Hagen's private page in the browser (/admin): signed in with Hubricon's own sign-in (a passkey, assets/sign-in.js;
// the session is a cookie this script never sees), and /api/admin is asked again every 30 seconds while the page is in
// view, so it updates without a refresh. It opens on Today; each other room has its own hash (#teams, #calls, #demos,
// #clients, #money, #argo). A client opens their own screens, read-only, with "Viewing as" across the top. At the foot of
// Today's alerts, this device's push alerts go on and off. #caller is the calling screen: the keys below run a call
// without the mouse, and an outcome loads the next lead at once while it saves; #practice is the same screen on made-up
// owners (lib/practice.js), and saves nothing. #meet=<Meet> opens one booked demo: the invite, the text to send and the
// demo, which lives at /demo?meet=<Meet> (assets/demo-app.js). Argo's room looks at what is live as it opens.
import { adminPage, pushPanel, viewingStrip } from "/lib/admin_page.js";
import { BLOCK_OFF_MIN, BLOCK_ON_MIN, FLOW, OBJECTIONS } from "/lib/caller.js";
import { keptSaid } from "/lib/flow_page.js";
import { keepWords, wordsOf } from "/lib/flow_words.js";
import { meetTimes } from "/lib/meet.js";
import { ownerPage } from "/lib/owner_page.js";
import { afterPractice, practiceState, throwOne } from "/lib/practice.js";
import { rehearseLink } from "/lib/rehearse.js";
import { PART, morningNote, readMakers } from "/lib/team.js";
import { WORDS } from "/lib/sign_in.js";
import { adminApi as api } from "/assets/admin-api.js";
import { mountSignIn, signOut } from "/assets/sign-in.js";

const EVERY_MS = 30000;
// the pages anyone can open, asked for as Argo looks at what is live
const LIVE_PAGES = [["/", "The website"], ["/book", "Booking"], ["/demo", "The demo"], ["/app", "The owner's app"], ["/team", "The callers' page"]];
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
  viewing = null; tui = {}; liveNow = null;
  for (const k of ROOMS) rooms[k] = null;
  await signOut();
  history.replaceState(null, "", location.pathname);
  only("signin", WORDS.signedOut);
});
// the menu closes on a click anywhere else
document.addEventListener("click", (e) => { const m = $("[data-menu][open]"); if (m && !m.contains(e.target)) m.open = false; });

// ── the rooms, and a client's own screens ──
let tui = {};   // the team room: the team being changed or added to, the last thing said, a list being added
let dui = {};   // the demos room: who the rehearsal is for, and the last thing said
let liveNow = null;   // Argo's look at what is live now
let viewing = null, one = {};   // one: the Meet or the dropped file open in the demos room
const rooms = { today: null, teams: null, calls: null, demos: null, clients: null, money: null, argo: null, activity: null, caller: null, practice: null };
const ROOMS = Object.keys(rooms);
const NAMES = { today: "Today", teams: "Team", calls: "Calls", demos: "Demos", clients: "Clients", money: "Money", argo: "Argo", activity: "Every action" };
let logQ = "";
// a room's name; #meet=<Meet> or #drop=<event> for one of the demos, from an alert or the room; #client=<id>, with
// &room=<room> and &account=<name>, while Hagen moves through a client's screens; nothing at all is Today
const here = () => {
  const raw = location.hash.slice(1);
  if (ROOMS.includes(raw)) return { roomKey: raw, client: null };
  const h = new URLSearchParams(raw);
  if (h.get("meet")) return { roomKey: "demos", client: null, meet: h.get("meet") };
  if (h.get("drop")) return { roomKey: "demos", client: null, drop: h.get("drop") };
  return h.get("client") ? { roomKey: "clients", client: h.get("client"), room: h.get("room") || "home", account: h.get("account") } : { roomKey: "today", client: null };
};
/** The calling screen, for real or on made-up owners: the same keys and buttons run both. */
const calling = () => ["caller", "practice"].includes(here().roomKey);
function sizes() {
  const phone = innerWidth <= 760;
  const width = Math.round(Math.min(1280, innerWidth - (phone ? 24 : 40)));
  return { phone, width, height: Math.round(width * (phone ? 1.9 : 0.69)) };
}

/** What is typed in the Team room's forms, the closers' and the box for a video room, put back after a redraw: a link copied, a list going in or a refresh landing
 *  never costs anyone what they were typing. */
const teamForms = () => [...document.querySelectorAll("#app :is([data-team-form], [data-people-form], [data-closers-form], [data-room-ask-form])")].map((f) => [f, f.matches("[data-room-ask-form]") ? "room" : f.matches("[data-closers-form]") ? "closers" : f.matches("[data-team-form]") ? `team ${f.dataset.id ?? "new"}` : `people ${f.closest("[data-team]").dataset.team}`]);
function heldForms() {
  const held = new Map(teamForms().map(([f, key]) => [key, { open: [...f.querySelectorAll("details")].map((d) => d.open),
    fields: new Map([...f.elements].filter((el) => el.name).map((el) => [`${el.name} ${el.type === "checkbox" ? el.value : ""}`, { value: el.value, checked: el.checked, at: el === document.activeElement ? el.selectionStart ?? 0 : null }])) }]));
  return () => {
    for (const [f, key] of teamForms()) {
      const was = held.get(key);
      if (!was) continue;
      f.querySelectorAll("details").forEach((d, i) => { d.open = was.open[i] ?? d.open; });
      for (const el of f.elements) {
        const w = el.name && was.fields.get(`${el.name} ${el.type === "checkbox" ? el.value : ""}`);
        if (!w) continue;
        if (el.type === "checkbox") el.checked = w.checked; else el.value = w.value;
        if (w.at !== null) { el.focus({ preventScroll: true }); if (el.type !== "checkbox") el.setSelectionRange(w.at, w.at); }
      }
    }
  };
}

function draw() {
  const putBack = heldForms();
  only(null);
  const { client, room, roomKey } = here();
  if (client) {
    if (!viewing) return;
    $("#app").innerHTML = `<div class="is-viewing">${viewingStrip(viewing.business)}${ownerPage(viewing.view, { room: viewing.view.account ? "account" : room, ...sizes() })}</div>`;
    const plan = $("[data-plan]");
    if (plan) plan.innerHTML = `<p class="ow-tag">Their plan</p><p class="ow-note">Their card and plan are in Stripe.</p>`;
    for (const el of $("#app").querySelectorAll(".ow-main :is(button, input, select, textarea)")) el.disabled = true;
    document.title = `Viewing as ${viewing.business} · Hubricon`;
    return;
  }
  if (calling()) { drawCaller(); return; }
  $("#app").innerHTML = adminPage(rooms.clients, { ...sizes(), room: roomKey, today: rooms.today, push: pushState, calls: rooms.calls, money: rooms.money, demos: rooms.demos, demosUi: dui, argo: rooms.argo, check: liveNow, teams: rooms.teams, teamsUi: tui, log: rooms.activity, ...one });
  putBack();
  if (roomKey === "today" && rooms.today && pushState === undefined) loadPush();
  if (roomKey === "clients" && query) { const f = $("[data-client-search]"); if (f) f.value = query; filter(); }
  document.title = `${one.booked?.meet.business ?? NAMES[roomKey]} · Hubricon`;
}

async function open({ quiet = false } = {}) {
  const { client, account, roomKey, meet, drop } = here();
  const q = client ? `?client=${encodeURIComponent(client)}${account ? `&account=${encodeURIComponent(account)}` : ""}`
    : meet ? `?meet=${encodeURIComponent(meet)}` : drop ? `?drop=${encodeURIComponent(drop)}`
    : roomKey === "activity" ? `?room=activity&q=${encodeURIComponent(logQ)}` : roomKey === "clients" ? ""
    : roomKey === "practice" ? "?push=1" : `?room=${roomKey}`;   // practice reads nothing: only whether this is still Hagen's session
  if (!quiet) { one = {}; dui.said = ""; dui.roomSaid = ""; if (tui.keep) tui.keep = false; else tui.said = ""; }
  // practice starts over each time, and nothing of it (a consent ticked, a demo booked, a note) reaches a real call
  if (calling() && !quiet && (roomKey === "practice" || cuiOf !== roomKey)) {
    cui = { ...fresh(), said: "" }; cuiOf = roomKey;
    $("[data-note]")?.remove();
    if (roomKey === "practice") rooms.practice = practiceState();
  }
  if (!client && !quiet && inside) draw();   // the room's frame at once, its figures as they come
  const asked = location.hash, before = changes;
  const { status, data } = await api(q);
  if (asked !== location.hash) return null;   // he moved on while it was read
  if (quiet && before !== changes) return null;   // read before a change that is on the page already
  if (status === 401) { inside = false; return only("signin"); }
  if (status === 403) return only("closed");
  inside = true;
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
  else if (roomKey !== "practice") {
    const got = data[{ clients: "view", activity: "log" }[roomKey] ?? roomKey];
    viewing = null;
    // a refresh that changed nothing leaves the page as it is
    if (quiet && JSON.stringify(rooms[roomKey]) === JSON.stringify(got) && $(".hq")) return null;
    rooms[roomKey] = got;
  }
  draw();
  if (roomKey === "argo" && !quiet) look();
}
let changes = 0;      // counts what was changed under Demos, so a refresh asked for before one never undoes it on the page
let inside = false;   // the last answer was for a founder's session: the frame may be drawn before the next one comes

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
  open();
}
// the back button leaves a client's screens or a room without a hash to change to
addEventListener("popstate", () => { if (!location.hash) { viewing = null; one = {}; open(); } });
addEventListener("hashchange", () => { if (location.hash) open(); });

// the activity log's search asks the server, which searches the last 30 days of every client's
document.addEventListener("submit", (e) => {
  if (!e.target.matches("[data-log-search]")) return;
  e.preventDefault();
  logQ = new FormData(e.target).get("q") ?? "";
  rooms.activity = null;
  open();
});
addEventListener("keydown", (e) => { if (e.key === "Escape" && here().client) location.hash = "clients"; });
// a new width only: a phone's keyboard opening is a resize too, and a redraw would wipe what is being typed
let wide = innerWidth;
addEventListener("resize", () => { if (innerWidth === wide) return; wide = innerWidth; if ($("#app").firstElementChild && !typing(document.activeElement)) draw(); });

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
const live = () => document.visibilityState === "visible" && $("#app").firstElementChild && !here().client && !here().meet && !here().drop && !["activity", "caller", "practice"].includes(here().roomKey)
  // a refresh would close what is open or clear what is being typed
  && !(here().roomKey === "demos" && ($("[data-rehearse-form]")?.contains(document.activeElement) || $("#cp-names")?.value || document.activeElement?.matches("[data-give], #cp-names"))) && !$("#app details[open]")
  && !(here().roomKey === "teams" && (tui.adding || tui.edit || tui.add || $("[data-new-team]")?.contains(document.activeElement) || $("#tm-names")?.value || $("#tm-lead")?.value));
setInterval(() => { if (live()) open({ quiet: true }); }, EVERY_MS);
document.addEventListener("visibilitychange", () => { if (live()) open({ quiet: true }); });

/** Whether a button that needs two presses has had the second; a double click is one press. */
function sure(b) {
  const first = Number(b.dataset.sure ?? 0);
  if (!first) b.dataset.sure = String(Date.now());
  return Boolean(first) && Date.now() - first > 600;
}

// ── the team room: a team made, added to or changed, everyone's links, and the state lists ──
function teamsSay(said) { tui.said = said; if (here().roomKey === "teams") draw(); }
let saving = false;   // one change at a time, so a second press on "Make the team" never makes two
/** form: the one that was sent, emptied and closed once it is saved. said: a line, or one made from the team before and after. */
async function teamsDo(body, said, form = null) {
  if (saving) return;
  saving = true;
  const { status, data } = await api("", body).finally(() => { saving = false; });
  if (status === 401) return only("signin");
  // what was typed stays on the page when it is refused
  if (status !== 200) { const el = $("[data-said]"); if (el) { el.textContent = data.say ?? "That didn't save. Try it again."; el.scrollIntoView({ block: "nearest" }); } return; }
  const before = rooms.teams;
  rooms.teams = data.teams;
  // a form still open on the page has the sent words in it: emptied, so the redraw doesn't put them back
  const sent = form && teamForms().find(([f, key]) => key === form)?.[0];
  if (sent) { sent.reset(); for (const d of sent.querySelectorAll("details")) d.open = false; }
  if (form?.startsWith("people")) tui.add = null;
  else if (form !== "team new" && !body.repOff) tui.edit = null;
  teamsSay(typeof said === "function" ? said(before, data.teams) : said);
}
async function copied(text, said) {
  try { await navigator.clipboard.writeText(text); teamsSay(said); } catch { prompt("Copy this:", text); }
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("button");
  if (!b || here().roomKey !== "teams" || !rooms.teams) return;
  const team = rooms.teams.teams.find((t) => t.id === b.closest("[data-team]")?.dataset.team), rep = team?.people.find((p) => p.id === b.closest("[data-rep]")?.dataset.rep);
  if (!team) return;
  if (b.matches("[data-copy-team-link]")) copied(team.link, `${team.lead}'s link is copied. Send it to them once: it works every day.`);
  else if (b.matches("[data-copy-rep-link]")) copied(rep.link, `${rep.name}'s link is copied. It's theirs alone, and it works every day.`);
  else if (b.matches("[data-copy-team-note]")) copied(morningNote({ day: rooms.teams.day, reps: team.people }), `A message with everyone's link is copied. Paste it in ${team.name}'s chat.`);
  else if (b.matches("[data-edit-team]")) { tui = { ...tui, edit: team.id, add: null, said: "" }; draw(); $("[data-team-card] input")?.focus(); }
  else if (b.matches("[data-add-people]")) { tui = { ...tui, add: team.id, edit: null, said: "" }; draw(); $("[data-people-form] textarea")?.focus(); }
  else if (b.matches("[data-cancel-team]")) { tui = { ...tui, add: null, edit: null, said: "" }; draw(); }
  else if (b.matches("[data-new-link], [data-end-team], [data-rep-off]")) {
    // pressed twice, so a slip closes nobody's link
    if (!sure(b)) { b.textContent = b.matches("[data-end-team]") ? "Press again to stop it" : b.matches("[data-rep-off]") ? "Press again" : "Press again: the old link closes"; return; }
    if (b.matches("[data-rep-off]")) teamsDo({ repOff: { team: team.id, rep: rep.id } }, `${rep.name} is off the team. Their link is closed and their numbers go to someone else.`);
    else if (b.matches("[data-end-team]")) teamsDo({ teamEnd: team.id }, `${team.name} is stopped, and its links are closed.`);
    else teamsDo({ teamLink: team.id }, `${team.lead} has a new link. The old one is closed.`);
  }
});
document.addEventListener("submit", (e) => {
  if (e.target.matches("[data-people-form]")) {
    e.preventDefault();
    const id = e.target.closest("[data-team]").dataset.team, on = (v) => v?.teams.find((t) => t.id === id)?.people.length ?? 0;
    // counted from the team itself: a name typed twice or already on it is not a person added
    teamsDo({ teamAdd: { team: id, names: new FormData(e.target).get("names") } }, (was, is) => { const n = on(is) - on(was); return `${n === 1 ? "One person" : `${n} people`} added. Copy everyone's links and send them.`; }, `people ${id}`);
    return;
  }
  if (!e.target.matches("[data-team-form]")) return;
  e.preventDefault();
  const d = new FormData(e.target), id = e.target.dataset.id, names = d.get("names")?.trim() ?? "", lead = d.get("lead").trim();
  teamsDo({ team: { ...(id ? { id } : {}), name: d.get("name"), lead, states: d.getAll("states"), names } },
    id ? "Saved." : names ? "The team is ready. Copy everyone's links and send them." : `The team is ready. Copy ${lead}'s link and send it: they type their people's names.`, `team ${id || "new"}`);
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
      if (status !== 200) { return listDone(`${data.say ?? "The list stopped part way."} ${added.toLocaleString("en-US")} were added. Add the same file again: it carries on from there.`); }
      added += data.added;
    }
  }
  listDone([wrong, all ? `${added.toLocaleString("en-US")} numbers added${all > added ? `; ${(all - added).toLocaleString("en-US")} were here already` : ""}.` : ""].filter(Boolean).join(" "));
});
/** Said where he is looking: on Team now, or the next time he opens it. Whatever other room he is in is left alone. */
function listDone(said) {
  const there = here().roomKey === "teams";
  tui = { ...tui, adding: null, said, keep: !there };
  if (there) { draw(); open({ quiet: true }); }
}

// ── the calls room ──
// what the browser holds for the call in progress; an outcome sends it with the call and starts afresh
const fresh = () => ({ step: 0, view: "flow", objection: null, hit: [], okToText: false, panel: null, search: "", newObjection: null, said: cui?.said ?? "" });
let cui = null, cuiOf = null;   // cuiOf: which calling screen it belongs to, "caller" or "practice"
cui = fresh();
// Hagen's own words for each step, on this device; the calls room and practice share them
const store = () => { try { return localStorage; } catch { return null; } };
let words = wordsOf(store(), "you"), wordsKept = true;
const stepKey = () => FLOW[cui.step].key;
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
  if (!calling()) return;   // a save that ends after he has moved to another room
  const note = $("[data-note]")?.value ?? "", own = document.activeElement?.matches?.("[data-own-words]") ? document.activeElement : null, caret = own?.selectionStart;
  const { roomKey } = here(), state = rooms[roomKey];
  $("#app").innerHTML = adminPage(null, { ...sizes(), room: roomKey, [roomKey]: state, callerUi: { ...cui, words, kept: wordsKept, now: new Date(), timer: timer() } });
  const n = $("[data-note]");
  if (n) n.value = note;
  // a refresh while he writes his own words leaves him where he was in them
  const again = own && !focus ? $(`[data-own-words="${own.dataset.ownWords}"]`) : null;
  if (again) { again.focus({ preventScroll: true }); again.setSelectionRange(caret, caret); }
  if (focus) { const el = $(focus); if (el) { el.focus(); if (["text", "search"].includes(el.type)) el.setSelectionRange(el.value.length, el.value.length); } }
  document.title = state?.lead ? `${state.lead.first ?? state.lead.business} · ${state.practice ? "Practice" : "Calls"}` : "Calls · Hubricon";
}

const OUTCOME_SAID = { no_answer: "no answer", voicemail: "voicemail left", wrong_number: "wrong number", not_interested: "not interested", callback: "callback set", meet_booked: "Meet booked", dnc: "on the do-not-call list" };
async function record(outcome, extra = {}) {
  const st = rooms[here().roomKey], lead = st?.lead;
  if (!lead) return;
  if (st.practice) {
    rooms.practice = afterPractice(st, { outcome, step: stepKey(), objections: cui.hit });
    cui = { ...fresh(), said: `${lead.first}: ${OUTCOME_SAID[outcome]}. Practice, so nothing was saved. Here's the next one.` };
    const n = $("[data-note]"); if (n) n.value = "";
    drawCaller();
    return;
  }
  const t = timer();
  const call = { lead: lead.id, outcome, step: stepKey(), objections: cui.hit, newObjection: cui.newObjection, note: $("[data-note]")?.value ?? "",
    block: t.block, okToText: cui.okToText, ...extra };
  // the next lead at once, its note empty; the save runs behind it
  const said = `${lead.first ?? lead.business}: ${OUTCOME_SAID[outcome]}.`;
  rooms.caller = { ...st, lead: st.upcoming, upcoming: null, closed: st.upcoming ? null : "Reading the next lead." };
  cui = { ...fresh(), said };
  const n = $("[data-note]"); if (n) n.value = "";
  drawCaller();
  const queue = [...unsaved, call];
  unsaved = [];
  let last = null, out = false;
  // what the save says is for the real list alone: he may be practicing by the time it comes back
  const say = (line) => { if (cuiOf === "caller") cui.said = line; };
  for (const c of queue) {
    const { status, data } = await api("", { call: c });
    if (status === 401) out = true;
    if (status === 200) last = data.caller;
    else if (status === 404 || status === 422) say(data.say ?? "That call wasn't saved.");
    else unsaved.push(c);
  }
  if (unsaved.length) say(`${unsaved.length === 1 ? "One call hasn't" : `${unsaved.length} calls haven't`} saved yet. It goes with the next.`);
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
  cui.panel = "meet"; cui.view = "flow"; cui.step = FLOW.length - 1;
  cui.times = meetTimes(new Date(), rooms[here().roomKey].lead.tz || "America/Chicago");
  drawCaller("[data-meet-email]");
  // on a phone the button pressed is far below the form it opens
  $("[data-meet-form]")?.scrollIntoView({ block: "center", behavior: "instant" });
}
/** What they push back with, before the answer: said out loud first, then shown. */
function throwAt() {
  const key = throwOne(rooms.practice, cui.hit);
  cui.view = "thrown"; cui.objection = key;
  drawCaller();
  inView();
}
/** On a phone the words sit above the objections: what was just opened is brought into view. */
const inView = () => $(".cl-script")?.scrollIntoView({ block: "nearest", behavior: "instant" });
function stepBy(by) {
  cui.view = "flow";
  cui.step = Math.max(0, Math.min(rooms[here().roomKey].lead.flow.steps.length - 1, cui.step + by));
  drawCaller();
}
async function book(at) {
  if (rooms[here().roomKey]?.practice) {
    const st = rooms.practice;
    rooms.practice = afterPractice(st, { outcome: "meet_booked", step: stepKey(), objections: cui.hit });
    cui = { ...fresh(), booked: { lead: st.lead, at }, said: "" };
    return drawCaller();
  }
  const lead = rooms.caller?.lead;
  if (!lead) return;
  const email = $("[data-meet-email]")?.value?.trim() ?? "";
  const call = { lead: lead.id, outcome: "meet_booked", step: stepKey(), objections: cui.hit, newObjection: cui.newObjection, note: $("[data-note]")?.value ?? "",
    block: timer().block, okToText: cui.okToText, meet: { at, email } };
  cui.said = "Booking…";
  drawCaller();
  const { status, data } = await api("", { call });
  if (status === 200 && data.booked) rooms.caller = data.caller;
  if (cuiOf !== "caller") return;
  if (status === 200 && data.booked) {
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
  const state = calling() ? rooms[here().roomKey] : null;
  if (!state || e.metaKey || e.ctrlKey || e.altKey) return;
  if (cui.view === "settings") { if (e.key === "Escape") { cui.view = "flow"; drawCaller(); } return; }
  if (cui.booked) {
    if (e.key === "Enter" && !typing(e.target)) { e.preventDefault(); cui = fresh(); drawCaller(); }
    return;
  }
  if (!state.lead) return;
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
  if (state.practice && k === "?") { take(); throwAt(); }
  else if (cui.view === "thrown" && k === "Enter") { take(); openObjection(cui.objection); }
  else if (state.practice && k === "Enter") take();
  else if (k === "Enter") { take(); if (timer().mode !== "on") startBlock(); $("[data-call]")?.click(); }
  else if (k === " " || k === "ArrowRight" || k === "ArrowDown") { take(); stepBy(1); }
  else if (k === "ArrowLeft" || k === "ArrowUp") { take(); stepBy(-1); }
  else if (k === "Escape") { take(); cui.view = "flow"; cui.panel = null; drawCaller(); }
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
  inView();
}

// the text to send, on a demo just booked in the calls room or one opened from the demos
document.addEventListener("click", (e) => {
  const el = e.target.closest?.("[data-copy-message]");
  if (!el) return;
  const text = (one.booked ?? one.dropped ?? cui.booked)?.message?.text ?? "";
  navigator.clipboard?.writeText(text).then(() => { el.textContent = "Copied"; }, () => { el.textContent = "Select the text and copy it"; });
});
document.addEventListener("click", (e) => {
  if (!calling()) return;
  if (e.target.closest?.("[data-throw]")) { throwAt(); return; }
  const move = e.target.closest?.("[data-flow]");
  if (move) { cui.panel = null; stepBy(FLOW.findIndex((x) => x.key === move.dataset.flow) - cui.step); $(`[data-flow="${move.dataset.flow}"]`)?.focus({ preventScroll: true }); inView(); return; }
  const side = e.target.closest?.("[data-side]");
  if (side) { cui.view = side.dataset.side; cui.panel = null; drawCaller(); inView(); return; }
  const el = e.target.closest?.("[data-outcome], [data-objection], [data-back], [data-cancel], [data-timer], [data-new-objection-open], [data-callback], [data-caller-settings], [data-ok-to-text], [data-booked-next]");
  if (!el) return;
  if (el.matches("[data-booked-next]")) { cui = fresh(); drawCaller(); return; }
  if (el.matches("[data-ok-to-text]")) { cui.okToText = el.checked; return; }
  if (el.matches("[data-timer]")) { startBlock(); return; }
  if (el.matches("[data-caller-settings]")) { cui.view = "settings"; drawCaller(); return; }
  if (el.matches("[data-back], [data-cancel]")) { cui.view = "flow"; cui.panel = null; drawCaller(); return; }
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
  if (!calling()) return;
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
    cui.said = !said ? "" : rooms[here().roomKey]?.practice ? "On a real call this is logged in their words. Practice, so it isn't kept." : "Logged with this call. Choose its outcome when it ends.";
    drawCaller();
  } else if (f.matches("[data-settings-form]")) {
    e.preventDefault();
    const d = new FormData(f);
    const { status, data } = await api("", { callerSettings: { callbackNumber: d.get("callbackNumber") ?? "", meetLink: d.get("meetLink") ?? "" } });
    if (status === 200) { const r = await api("?room=caller"); if (r.status === 200) rooms.caller = r.data.caller; cui.settingsSaid = "Saved."; }
    else cui.settingsSaid = data.say ?? "That didn't save. Try it again.";
    drawCaller();
  }
});

document.addEventListener("input", (e) => {
  const own = calling() && e.target.matches?.("[data-own-words]") ? e.target.dataset.ownWords : null;
  if (own) {
    words = { ...words, [own]: e.target.value };
    wordsKept = keepWords(store(), "you", own, e.target.value);
    $("[data-words-kept]").textContent = keptSaid(wordsKept);
    return;
  }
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

// ── the demos room: a rehearsal, for whoever is typed in ──
const rehearsal = () => { const f = $("[data-rehearse-form]"), d = new FormData(f); return { business: d.get("business").trim(), first: d.get("first").trim(), city: d.get("city").trim(), trade: d.get("trade"), file: d.get("file") === "on" }; };
document.addEventListener("input", (e) => {
  if (!e.target.closest?.("[data-rehearse-form]")) return;
  dui.rehearsal = rehearsal();
  const link = rehearseLink(dui.rehearsal);
  $("[data-rehearse-demo]").href = link; $("[data-rehearse-presenter]").href = `${link}#presenter`;
});
document.addEventListener("submit", (e) => { if (e.target.matches("[data-rehearse-form]")) { e.preventDefault(); $("[data-rehearse-demo]").click(); } });
document.addEventListener("click", async (e) => {
  if (!e.target.closest?.("[data-copy-rehearsal]")) return;
  const link = `${location.origin}${rehearseLink(rehearsal())}`;
  try { await navigator.clipboard.writeText(link); $("[data-rehearse-said]").textContent = "Copied. Anyone with it can rehearse this demo, with no sign-in."; } catch { prompt("Copy this:", link); }
});

// ── a demo with no video room: the link pasted on Today, under Demos or on the demo itself ──
document.addEventListener("submit", async (e) => {
  if (!e.target.matches("[data-room-ask-form]")) return;
  e.preventDefault();
  const form = e.target, asked = location.hash;
  if (form.dataset.sent) return;   // pressed twice: once is enough
  form.dataset.sent = "1"; changes++;
  const { status, data } = await api("", { demoRoom: new FormData(form).get("link") });
  changes++;
  if (status === 401) return only("signin");
  if (status !== 200) {
    // the page may have been drawn again while it was sent: said on the one he is looking at, with what he typed still there
    delete form.dataset.sent;
    const el = $("p[data-room-ask-said]");
    if (el) el.textContent = data.say ?? "That didn't save. Try it again.";
    $("#cp-ask")?.focus();
    return;
  }
  rooms.demos = data.demos;
  delete rooms.today;   // the copy kept of Today still asks: it is read again before it shows
  if (asked !== location.hash) return;
  dui.roomSaid = "Saved. Every owner with a demo coming up can join it now.";
  if (here().roomKey === "demos" && !here().meet) draw(); else await open({ quiet: true });
});

// ── the demos room: who runs each demo, and the closers' links ──
const closersSay = (said) => { dui.closersSaid = said; if (here().roomKey === "demos") draw(); };
let line = Promise.resolve(), waiting = 0;   // changes go one after another, so a second quick pick is kept, never dropped
function closersDo(body, said, { form = false } = {}) {
  waiting++; changes++;
  const typed = $("#cp-names")?.value;
  line = line.then(async () => {
    const { status, data } = await api("", body);
    waiting--; changes++;
    if (status === 401) return only("signin");
    if (status === 200) rooms.demos = data.demos;
    dui.closersSaid = status === 200 ? said : data.say ?? "That didn't save. Try it again.";
    // the name that was added leaves the box, unless another is being typed there by now
    if (form && status === 200 && $("#cp-names")?.value === typed) $("#cp-names").value = "";
    // the page is drawn once nothing waits, or a pick still on its way would show as undone
    if (!waiting && here().roomKey === "demos") draw();
  });
}
document.addEventListener("change", (e) => {
  if (!e.target.matches("[data-give]")) return;
  const m = rooms.demos.coming.find((x) => x.id === e.target.dataset.give), c = rooms.demos.closers.find((x) => x.id === e.target.value);
  closersDo({ demoTo: { meet: m.id, closer: c?.id ?? null } }, c ? `${m.business}'s demo is ${c.name}'s now, and it's on their page.` : `Nobody is down to run ${m.business}'s demo.`);
});
document.addEventListener("submit", (e) => {
  if (!e.target.matches("[data-closers-form]")) return;
  e.preventDefault();
  if (e.target.dataset.sent) return;   // pressed twice: once is enough
  e.target.dataset.sent = "1";
  closersDo({ closersAdd: new FormData(e.target).get("names") }, "Added. Copy their link and send it, then give them a demo above.", { form: true });
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-copy-closer], [data-closer-new], [data-closer-off]"), c = b && rooms.demos?.closers?.find((x) => x.id === b.closest("[data-closer]").dataset.closer);
  if (!c) return;
  if (b.matches("[data-copy-closer]")) {
    try { await navigator.clipboard.writeText(c.link); closersSay(`${c.name}'s link is copied. It's theirs alone: whoever has it sees their demos.`); } catch { prompt("Copy this:", c.link); }
    return;
  }
  // pressed twice, so a slip closes nobody's link
  const off = b.matches("[data-closer-off]");
  if (!sure(b)) { b.textContent = off ? "Press again to remove" : "Press again: the old link closes"; return; }
  if (off) closersDo({ closerOff: c.id }, `${c.name} is off, and their link is closed.${c.coming ? " Give their demos to someone else above." : ""}`);
  else closersDo({ closerLink: c.id }, `${c.name} has a new link. The old one is closed.`);
});

// ── Argo: what is live now, checked on the server, and the public pages opened from here as a visitor would ──
async function look() {
  if (liveNow?.running) return;
  liveNow = { ...(liveNow ?? {}), running: true, say: null };
  const show = () => { if (here().roomKey === "argo") draw(); };
  show();
  const { status, data } = await api("?check=1");
  if (status === 401) { liveNow = null; return only("signin"); }
  if (status !== 200) { liveNow = { say: data.say ?? "The check didn't run. Try it again." }; return show(); }
  liveNow = { ...data.check, running: true };
  show();
  const pages = await Promise.all(LIVE_PAGES.map(async ([path, name]) => {
    try { const r = await fetch(path, { cache: "no-store", credentials: "omit" }); return { key: path, name, ok: r.ok, said: r.ok ? "Opens." : `Answers ${r.status} instead of opening.` }; }
    catch { return { key: path, name, ok: false, said: "Didn't open." }; }
  }));
  liveNow = { ...data.check, checks: [...data.check.checks, ...pages] };
  show();
}
document.addEventListener("click", (e) => { if (e.target.closest?.("[data-check-now]")) look(); });

if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => { /* it installs without it, only not as an app */ });
open();
