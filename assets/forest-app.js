// The Forest in the browser (docs/build/SPEC.md section 12, task 8a): Hagen signs in with the magic
// link and a code from his authenticator app (Supabase's TOTP factor), the session stays on this
// device, and /api/forest is asked again every 30 seconds while the page is in view, so it updates
// without a refresh. A tree opens that client's own screens, read-only, with "Viewing as" across the top.
// At the foot of ALERTS, this device's push alerts go on and off (task 8c).
import { forestPage, pushPanel, viewingStrip } from "/lib/forest_page.js";
import { ownerPage } from "/lib/owner_page.js";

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
const rooms = { money: null, learning: null, activity: null };
const ROOMS = ["money", "learning", "activity"];
let logQ = "";
// #money, #learning or #activity for the Forest's own rooms; #client=<id>, with &room=<room> and
// &account=<name> while Hagen moves through a client's screens
const here = () => {
  const raw = location.hash.slice(1);
  if (ROOMS.includes(raw)) return { forestRoom: raw, client: null };
  const h = new URLSearchParams(raw);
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
  const { client, account, forestRoom } = here();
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
    const got = data.money ?? data.learning ?? data.log;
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
setInterval(() => { if (document.visibilityState === "visible" && !here().client && here().forestRoom !== "activity") open({ quiet: true }); }, EVERY_MS);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") open({ quiet: true }); });

if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => { /* it installs without it, only not as an app */ });
open();
