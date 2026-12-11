// The owner app in the browser (docs/build/SPEC.md section 10, task 7a): sign in with the magic link,
// keep the session on this device, ask /api/owner for Home and draw it with
// lib/owner_page.js, and send a dropped or chosen file to be read at once. Until the owner opens their
// tree it is the setup screen (task 7b): each panel's answer is sent as it is given.
import { alertsPanel, askAnswer, draftCard, mcpMade, ownerPage, placedCard, planPanel } from "/lib/owner_page.js";
import { replyFor, totalOf } from "/lib/text_order.js";
import { carryWhen, KEPT, keptDo } from "/lib/carry.js";
import { beat, breathe, calmNow } from "/lib/motion.js";
import { EVENT_MS, actedLine, eventsBetween, seenOf, stepsOf } from "/lib/tree_events.js";
import { treeCamera } from "/assets/owner-tree.js";

const SUPABASE_URL = "https://cgqvdnhgbfxikzdqqaws.supabase.co";
const SUPABASE_KEY = "sb_publishable_byrEWlQDgM9fDW-2bwIA3w_XA0mrg5X";
const KEY = "hubricon_session";
const $ = (s, el = document) => el.querySelector(s);

// ── the session: kept on this device and renewed, so the owner stays signed in ──
const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s?.access_token ? s : null; } catch { return null; } };
const forget = () => { try { localStorage.removeItem(KEY); } catch { /* private mode */ } };

// ── a setup sitting (lib/sitting.js): the card-saved page leaves the owner one, on the Meet, good for the first hours,
// and this page opens straight into setup with it. It is kept in this browser by /start (assets/start.js), for a card
// page this browser opened itself, and it arrives no other way: nothing in an address is ever taken as one, so a
// link somebody sends cannot seat its reader in their business. It is sent as it was given and never read here;
// the owner's own sign-in replaces it ──
const SIT = "hubricon_sitting";
const sitLoad = () => { try { const t = localStorage.getItem(SIT); return /^[A-Za-z0-9_-]{60,600}$/.test(t ?? "") ? t : null; } catch { return null; } };
// a sitting that ends takes what was carried for it (carryIn, below): the export /start kept is deleted with it
const sitForget = () => { const had = sitLoad(); try { localStorage.removeItem(SIT); } catch { /* private mode */ } if (had) dropCarry(); };
const SIGN_IN_FIRST = "That one needs your sign-in. Enter your email and I'll send the link. Your tree stays as it is.";

if (location.hash.includes("access_token=")) {
  const h = new URLSearchParams(location.hash.slice(1));
  save({ access_token: h.get("access_token"), refresh_token: h.get("refresh_token"), expires_at: Number(h.get("expires_at") || 0) });
  sitForget();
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
    const renewed = { access_token: d.access_token, refresh_token: d.refresh_token || s.refresh_token, expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600) };
    save(renewed);
    return renewed;
  } catch { forget(); return null; }
}

// ── signing in ──
let signinSay = "";   // what the server said when a sitting ended
function showSignin(said = signinSay) {
  $("#app").innerHTML = "";
  $("#signin").hidden = false;
  $("#signin-said").textContent = said;
  // in a sitting the tree is one press away: signing in is only for what a sitting can't do
  $("#signin-back").hidden = !sitLoad();
}
$("#signin-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("#email").value.trim();
  const said = $("#signin-said");
  said.textContent = "Sending…";
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/otp?redirect_to=${encodeURIComponent(location.origin + "/app")}`, {
      method: "POST", headers: { apikey: SUPABASE_KEY, "content-type": "application/json" }, body: JSON.stringify({ email, create_user: false }),
    });
    if (!res.ok) throw new Error("not sent");
    said.textContent = "The link is on its way. Open it on this device. If it isn't there in a minute, look in spam for \"Hubricon\".";
  } catch {
    said.textContent = "I couldn't send it to that address. Check it, or text Hagen.";
  }
});

// ── what the owner has seen of Home, kept on this device (task 16b): each change plays once, the first time ──
const SEEN = "hubricon_seen";
const seenKey = (v) => `${SEEN}:${v.business || "tree"}`;
const seenLoad = (v) => { try { return JSON.parse(localStorage.getItem(seenKey(v))); } catch { return null; } };
const seenSave = (v) => { try { localStorage.setItem(seenKey(v), JSON.stringify(seenOf(v))); } catch { /* private mode */ } };

// ── Home ──
let view = null;
// #home, #calls, or #account=<name>: an account's page is the tree zoomed in on its branch (task 7d)
const accountNow = () => (location.hash.startsWith("#account=") ? decodeURIComponent(location.hash.slice(9)) : null);
const roomNow = () => (accountNow() ? "account" : (location.hash.slice(1) || "home").replace(/[^a-z]/g, ""));
function sizes() {
  const phone = innerWidth <= 760;
  const width = Math.round(Math.min(1120, innerWidth - (phone ? 24 : 72 + 64)));
  return { phone, width, height: Math.round(width * (phone ? 1.9 : 0.69)) };
}
// Home's camera (assets/owner-tree.js, task 16a), and the account whose page the owner has just left, so
// coming back glides out from its branch to the whole tree
let camera = null, leftAccount = null;
function draw({ glide = false } = {}) {
  if (!view) return;
  $("#signin").hidden = true;
  const mcpWasOpen = Boolean($("[data-mcp-dialog]")?.open);
  $("#app").innerHTML = ownerPage(view, { room: roomNow(), ...sizes() });
  if (mcpWasOpen) mcpShow();
  pasteDraw();
  // the Hubris pulse breathes at rest; the tree on Home gets its camera and its pulse up the trunk
  breathe($(".ow-pulse"));
  const fig = $("[data-tree]");
  camera = fig && view.tree?.accounts?.length
    ? treeCamera(fig, view.tree, { from: leftAccount, onWalk: (name) => { location.hash = `account=${encodeURIComponent(name)}`; } })
    : null;
  if (fig && !camera) breathe(fig);
  leftAccount = null;
  // the changes since the owner last saw Home: remembered at once, so a refresh never plays them again
  if (roomNow() === "home" && view.state !== "setup" && view.tree) {
    const events = eventsBetween(seenLoad(view), view);
    seenSave(view);
    const acted = events.filter((e) => e.kind === "acted");
    const said = $("[data-acted]");
    if (acted.length && said) said.textContent = actedLine(acted);
    if (acted.length && !calmNow()) beat($(".ow-pulse"), "is-acting", EVENT_MS.acted);
    camera?.play(stepsOf(events));
  }
  // one beat of movement into the room the owner chose; nothing is hidden before it plays. Coming back to the
  // tree from an account, the camera's glide out is that beat.
  if (glide && !(camera && fig.querySelector("svg[data-level=close]"))) beat($(".ow"), "is-gliding", 320);
  document.title = `${view.business || "Your tree"} · Hubricon`;
  if (roomNow() === "wiring") { loadPlan(); loadAlerts(); }
  micReady();
}

async function api(method, body, query = "", { sittingOnly = false } = {}) {
  // a sitting first: it is the newest thing this browser was handed, and a sign-in by link clears it
  const sit = sitLoad();
  // what was made for one sitting (the export carried from /start) goes as that sitting or not at all
  const s = sit || sittingOnly ? null : await session();
  if (!sit && !s) return { status: 401, data: {} };
  const res = await fetch(`/api/owner${query}`, {
    method, headers: { authorization: sit ? `Sitting ${sit}` : `Bearer ${s.access_token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch { /* a page, not JSON */ }
  if (sit && res.status === 401) {
    // the sitting has ended: forget it, and ask again as whoever is signed in on this device
    sitForget();
    signinSay = data.say ?? "";
    if (!sittingOnly && await session()) return api(method, body, query);
  }
  // what a sitting can't do (a key, alerts, the plan, a download) waits for the owner's own sign-in
  if (sit && res.status === 403 && data.signin) showSignin(data.say ?? SIGN_IN_FIRST);
  return { status: res.status, data };
}

async function open() {
  const account = accountNow();
  const { status, data } = await api("GET", null, account ? `?account=${encodeURIComponent(account)}` : "");
  if (status === 401) return showSignin();
  if (status !== 200) return showSignin(data.say ?? "Your tree didn't open. Try again in a minute.");
  view = data.view;
  draw();
  carryIn();
}

// ── a file, chosen or dropped anywhere on the tree ──
const KIND = { invoices: "invoices", bills: "supplier bills", statement: "bank statement" };
async function send(file) {
  const line = $("[data-live]");
  if (line) line.textContent = `Reading ${file.name}.`;
  $(".ow-pulse")?.classList.add("is-reading");
  return read(file.name, await file.text());
}
/** One file's text to Hubris, and what it read said back. True once the server has answered it, whatever it said. */
async function read(name, text, { sittingOnly = false } = {}) {
  const said = $("[data-said]");
  const line = $("[data-live]");
  const count = $("[data-count]");
  if (line) line.textContent = `Reading ${name}.`;
  $(".ow-pulse")?.classList.add("is-reading");
  // under the steps, the lines of the file as Hubris takes them in
  const lines = Math.max(0, text.split(/\r?\n/).filter((l) => l.trim()).length - 1);
  if (count) count.textContent = `READING ${lines.toLocaleString("en-US")} LINES`;
  let status = 0, data = {};
  try { ({ status, data } = await api("POST", { file: { name, text } }, "", { sittingOnly })); } catch { /* the request never arrived */ }
  if (status === 401) { showSignin(); return true; }
  if (status !== 200) {
    $(".ow-pulse")?.classList.remove("is-reading");
    if (line) line.textContent = view.line;
    if (count) count.textContent = "";
    if (said) said.textContent = data.say ?? "That didn't go through. Try it again.";
    return status >= 400 && status < 500;
  }
  view = data.view;
  draw();
  const told = $("[data-said]");
  if (told) told.textContent = `I read ${data.read.lines.toLocaleString("en-US")} lines of your ${KIND[data.read.kind]}.`;
  const c = $("[data-count]");
  if (c) c.textContent = `${data.read.lines.toLocaleString("en-US")} LINES READ`;
  return true;
}

// ── the export read on /start, carried into setup (lib/carry.js). The owner pressed "Set up Hubris" under the line that
// says it goes with them, so it is read here once, the way a dropped file is: only into a setup still waiting for its
// sales file, and only as the sitting that card page was given. Once the server has answered, the record is deleted;
// if the request never arrived it stays for the next time this page opens, inside its day ──
let carrying = false;
function dropCarry() { return keptDo("readwrite", (s) => s.delete(KEPT.carry)).catch(() => {}); }
async function carryIn() {
  if (carrying || !sitLoad() || !globalThis.indexedDB) return;
  carrying = true;
  try {
    const rec = await keptDo("readonly", (s) => s.get(KEPT.carry));
    const setup = { open: view?.state === "setup", sales: Boolean(view?.setup?.panels?.find((p) => p.key === "sales")?.done) };
    const what = carryWhen(rec, { sitting: sitLoad(), setup });
    if (what === "drop" || (what === "send" && await read(rec.name, rec.text, { sittingOnly: true }))) await dropCarry();
  } catch { /* a browser that keeps nothing: setup asks for the file */ }
  carrying = false;
}

// ── setup's answers: the bank panel, the house rules, a panel left for later, and "Open Today" ──
async function answer(body) {
  const said = $("[data-said]");
  if (accountNow()) body = { ...body, account: accountNow() };
  const { status, data } = await api("POST", body);
  if (status === 401) return showSignin();
  if (status !== 200) { if (said) said.textContent = data.say ?? "That didn't go through. Try it again."; return; }
  view = data.view;
  draw();
}
document.addEventListener("submit", (e) => {
  const f = e.target;
  if (f.matches("[data-bank]")) {
    e.preventDefault();
    answer({ bank: { tools: f.tools.value, minutes_per_order: f.minutes_per_order.value, hourly_usd: f.hourly_usd.value } });
  } else if (f.matches("[data-rules]")) {
    e.preventDefault();
    answer({ rules: Object.fromEntries([...f.querySelectorAll("input[name]")].map((i) => [i.name, i.value])) });
  }
});
document.addEventListener("click", (e) => {
  const skip = e.target.closest?.("[data-skip]");
  if (skip) return answer({ skip: skip.dataset.skip });
  if (e.target.closest?.("[data-open]:not([disabled])")) answer({ open: true });
});
document.addEventListener("change", (e) => { if (e.target.matches("[data-upload]") && e.target.files[0]) send(e.target.files[0]); });
document.addEventListener("dragover", (e) => { const z = e.target.closest?.("[data-drop]"); if (z) { e.preventDefault(); z.classList.add("is-over"); } });
document.addEventListener("dragleave", (e) => e.target.closest?.("[data-drop]")?.classList.remove("is-over"));
document.addEventListener("drop", (e) => {
  const z = e.target.closest?.("[data-drop]");
  if (!z) return;
  e.preventDefault();
  z.classList.remove("is-over");
  if (e.dataTransfer.files[0]) send(e.dataTransfer.files[0]);
});

// ── moving between rooms, and The Calls (task 7c) ──
let wasAccount = accountNow();
addEventListener("hashchange", async () => {
  if (!view) return;
  // back on Home from an account's page: the camera starts on that branch and glides out
  if (wasAccount && roomNow() === "home") leftAccount = wasAccount;
  wasAccount = accountNow();
  // an account's page needs that account's orders, so it is fetched; the other rooms are already here
  if (accountNow() && view.account?.name !== accountNow()) {
    const { status, data } = await api("GET", null, `?account=${encodeURIComponent(accountNow())}`);
    if (status === 401) return showSignin();
    if (status === 200) view = data.view;
  }
  draw({ glide: true });
  scrollTo(0, 0);
});
addEventListener("keydown", (e) => { if (e.key === "Escape" && accountNow()) location.hash = "home"; });
document.addEventListener("click", (e) => {
  // a branch on the tree, or its name, opens its account's page: the camera glides into the branch first
  const branch = e.target.closest?.(".tp-branch[data-account], .tp-name[data-account]");
  if (branch) {
    if (camera && branch.closest("[data-tree]")) camera.walk(branch.dataset.account);
    else location.hash = `account=${encodeURIComponent(branch.dataset.account)}`;
    return;
  }
  const leaf = e.target.closest?.(".tp-order, .tp-expected, .tp-acorn");
  if (leaf) { const out = $("[data-leaf]"); if (out) out.textContent = leaf.querySelector("title")?.textContent ?? ""; return; }
  const shared = e.target.closest?.("[data-shared]");
  if (shared) { api("POST", { shared: shared.dataset.shared }).catch(() => {}); return; }
  const row = e.target.closest?.("[data-open-call]");
  if (row) {
    const ev = document.getElementById(row.getAttribute("aria-controls"));
    const open = row.getAttribute("aria-expanded") !== "true";
    row.setAttribute("aria-expanded", String(open));
    if (ev) ev.hidden = !open;
    return;
  }
  if (e.target.closest?.("[data-earlier]")) {
    document.querySelectorAll("[data-later]").forEach((el) => { el.hidden = false; });
    e.target.closest("[data-earlier]").remove();
    return;
  }
  const turn = e.target.closest?.("[data-turn]");
  if (turn) {
    const card = turn.closest(".ow-card");
    card.querySelector(".ow-card-front").hidden = true;
    card.querySelector(".ow-card-back").hidden = false;
    // kept so Hagen can see whether owners go straight to the number
    api("POST", { tap: turn.dataset.turn }).catch(() => {});
    return;
  }
  const a = e.target.closest?.("[data-answer]");
  if (a) { a.disabled = true; answer({ answer: { call: a.dataset.call, do: a.dataset.answer } }); return; }
  // The Verdict (task 7e): a seal on the rings finds its row; a row opens its certificate and lights its seal
  const seal = e.target.closest?.("[data-vd-call]");
  if (seal) { openCert(seal.dataset.vdCall, { scroll: true }); return; }
  const head = e.target.closest?.("[data-vd-open]");
  if (head) { openCert(head.dataset.vdOpen, { toggle: true }); return; }
  if (e.target.closest?.("[data-download]")) { download(); return; }
  // The Wiring (task 7f): "Take this over", and YOUR PLAN's three links
  const take = e.target.closest?.("[data-takeover-open]");
  if (take) {
    const why = document.getElementById(take.getAttribute("aria-controls"));
    const open = take.getAttribute("aria-expanded") !== "true";
    take.setAttribute("aria-expanded", String(open));
    if (why) why.hidden = !open;
    return;
  }
  const yes = e.target.closest?.("[data-takeover]");
  if (yes) {
    yes.disabled = true;
    api("POST", { takeover: yes.dataset.takeover }).then(({ data }) => {
      const out = yes.parentElement.querySelector("[data-takeover-said]");
      if (out) out.textContent = data.said ?? data.say ?? "";
    });
    return;
  }
  const act = e.target.closest?.("[data-plan-do]");
  if (act) { planDo({ do: act.dataset.planDo }, act); return; }
  if (e.target.closest?.("[data-plan-cancel]")) { const f = $("[data-plan-exit]"); if (f) { f.hidden = false; f.querySelector("textarea")?.focus(); } return; }
  if (e.target.closest?.("[data-plan-keep]")) { const f = $("[data-plan-exit]"); if (f) f.hidden = true; }
});
// ALERTS (task 7g-2): this device's web push, turned on and off from The Wiring
let pushKey;   // the server's VAPID public key: undefined until asked, null when push is not switched on
const pushable = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const iphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone();
function keyBytes(b64) {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
async function alertsState() {
  if (!pushable()) return iphone() ? "iphone" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.ready;
  return (await reg.pushManager.getSubscription()) ? "on" : "off";
}
async function loadAlerts() {
  const box = $("[data-alerts]");
  if (!box) return;
  if (pushKey === undefined) {
    const { status, data } = await api("GET", null, "?push=1");
    if (status === 401) return showSignin();
    pushKey = status === 200 ? data.key ?? null : null;
  }
  if (!pushKey) { box.hidden = true; return; }
  const state = await alertsState().catch(() => "unsupported");
  const install = box.querySelector(".ow-install")?.outerHTML ?? "";
  box.innerHTML = alertsPanel(state, { sitting: Boolean(sitLoad()) }) + install;
  box.hidden = false;
}
async function alertsDo(on, button) {
  const said = (t) => { const out = $("[data-alerts-said]"); if (out) out.textContent = t; };
  if (button) button.disabled = true;
  try {
    const reg = await navigator.serviceWorker.ready;
    if (on) {
      if ((await Notification.requestPermission()) !== "granted") { await loadAlerts(); return; }
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(pushKey) });
      const { status, data } = await api("POST", { push: { subscription: sub.toJSON(), device: navigator.userAgentData?.platform || navigator.platform || "" } });
      if (status === 401) return showSignin();
      if (status !== 200) { await sub.unsubscribe(); await loadAlerts(); said(data.say ?? "Alerts didn't turn on. Try it again."); return; }
      await loadAlerts();
      said("Done. The next win reaches this device.");
    } else {
      const sub = await reg.pushManager.getSubscription();
      if (sub) { await api("POST", { push: { off: sub.endpoint } }); await sub.unsubscribe(); }
      await loadAlerts();
      said("Alerts are off for this device. They come to your email instead.");
    }
  } catch {
    await loadAlerts();
    said("Alerts didn't change. Try it again.");
  }
}
document.addEventListener("click", (e) => {
  const on = e.target.closest?.("[data-alerts-on]"), off = e.target.closest?.("[data-alerts-off]");
  if (on) alertsDo(true, on);
  else if (off) alertsDo(false, off);
});
// YOUR PLAN: fetched when The Wiring opens, since it asks Stripe
async function loadPlan() {
  const box = $("[data-plan]");
  if (!box) return;
  const { status, data } = await api("GET", null, "?plan=1");
  if (status === 401) return showSignin();
  box.innerHTML = planPanel(status === 200 ? data.plan : null, status === 200 ? data.say : "Your plan didn't load. Try again in a minute.");
}
async function planDo(plan, button) {
  if (button) button.disabled = true;
  const { status, data } = await api("POST", { plan });
  if (status === 401) return showSignin();
  if (status === 200 && data.url) { location.href = data.url; return; }
  const box = $("[data-plan]");
  if (status === 200 && box) box.innerHTML = planPanel(data.plan);
  const said = $("[data-plan-said]");
  if (said) said.textContent = status === 200 ? (data.said ?? (plan.do === "pause" ? "Paused. Nothing is charged for a month, and your tree keeps growing." : "")) : (data.say ?? "That didn't go through. Try it again.");
  if (button && status !== 200) button.disabled = false;
}
document.addEventListener("submit", (e) => {
  if (!e.target.matches("[data-plan-exit]")) return;
  e.preventDefault();
  planDo({ do: "cancel", why: e.target.why.value });
});
// YOUR RULES: each number is saved the moment it changes
document.addEventListener("change", async (e) => {
  const form = e.target.closest?.("[data-wiring-rules]");
  if (!form) return;
  const said = $("[data-rules-said]");
  const { status, data } = await api("POST", { rules: Object.fromEntries([...form.querySelectorAll("input[name]")].map((i) => [i.name, i.value])) });
  if (status === 401) return showSignin();
  if (said) said.textContent = status === 200 ? "Saved. Hubris follows it from its next run." : (data.say ?? "That didn't save. Try it again.");
  if (status === 200) view = data.view;
});
addEventListener("keydown", (e) => {
  const seal = e.target.closest?.("[data-vd-call]");
  if (seal && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openCert(seal.dataset.vdCall, { scroll: true }); }
});
function openCert(id, { scroll = false, toggle = false } = {}) {
  const head = document.querySelector(`[data-vd-open="${CSS.escape(id)}"]`);
  const cert = document.getElementById(`cert-${id}`);
  if (!head || !cert) return;
  const open = toggle ? head.getAttribute("aria-expanded") !== "true" : true;
  head.setAttribute("aria-expanded", String(open));
  cert.hidden = !open;
  document.querySelectorAll("[data-vd-call].is-lit, [data-vd-row].is-lit").forEach((el) => el.classList.remove("is-lit"));
  if (open) document.querySelectorAll(`[data-vd-call="${CSS.escape(id)}"], [data-vd-row="${CSS.escape(id)}"]`).forEach((el) => el.classList.add("is-lit"));
  if (scroll) head.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
// "Download my Record": the owner's own Record, the checker and how to run it, as one .zip
async function download() {
  const said = $("[data-download-said]");
  const s = await session();
  if (!s) return showSignin(sitLoad() ? SIGN_IN_FIRST : undefined);
  if (said) said.textContent = "Packing your Record…";
  try {
    const res = await fetch("/api/owner?record=download", { headers: { authorization: `Bearer ${s.access_token}` } });
    if (!res.ok) throw new Error("not packed");
    const url = URL.createObjectURL(await res.blob());
    const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "hubricon-record.zip";
    const link = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    if (said) said.textContent = `Saved as ${name}. This file is yours. It carries its own checker.`;
  } catch {
    if (said) said.textContent = "Your Record didn't download. Try again in a minute.";
  }
}

// ── The Audience (task 7f-2): a stone or a line opens its booking; move, cancel, add, and the types ──
function openBooking(id, { scroll = false } = {}) {
  const card = document.getElementById(`booking-${id}`);
  if (!card) return;
  const open = card.hidden;
  document.querySelectorAll("[data-booking-card]").forEach((c) => { c.hidden = true; });
  document.querySelectorAll("[data-booking-open]").forEach((b) => b.setAttribute("aria-expanded", "false"));
  document.querySelectorAll(".au-stone.is-lit").forEach((s) => s.classList.remove("is-lit"));
  if (!open) return;
  card.hidden = false;
  document.querySelector(`[data-booking-open="${CSS.escape(id)}"]`)?.setAttribute("aria-expanded", "true");
  document.querySelector(`.au-stone[data-booking="${CSS.escape(id)}"]`)?.classList.add("is-lit");
  if (scroll) card.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
async function bookingDo(booking) {
  const { status, data } = await api("POST", { booking });
  if (status === 401) return showSignin();
  if (status === 200) { view = data.view; draw(); }
  const said = $("[data-booking-said]");
  if (said) said.textContent = status === 200 ? data.said : (data.say ?? "That didn't go through. Try it again.");
}
document.addEventListener("click", (e) => {
  const stone = e.target.closest?.(".au-stone[data-booking]");
  if (stone) { openBooking(stone.dataset.booking, { scroll: true }); return; }
  const line = e.target.closest?.("[data-booking-open]");
  if (line) { openBooking(line.dataset.bookingOpen); return; }
  const addOpen = e.target.closest?.("[data-booking-add-open]");
  if (addOpen) {
    const f = $("[data-booking-add]");
    const open = f.hidden;
    f.hidden = !open;
    addOpen.setAttribute("aria-expanded", String(open));
    if (open) f.querySelector("input")?.focus();
    return;
  }
  const card = e.target.closest?.("[data-booking-card]");
  if (!card) return;
  if (e.target.closest("[data-booking-move-open]")) { card.querySelector("[data-booking-move]").hidden = false; card.querySelector("[data-booking-cancel]").hidden = true; }
  else if (e.target.closest("[data-booking-cancel-open]")) { card.querySelector("[data-booking-cancel]").hidden = false; card.querySelector("[data-booking-move]").hidden = true; }
  else if (e.target.closest("[data-booking-cancel-keep]")) card.querySelector("[data-booking-cancel]").hidden = true;
  else if (e.target.closest("[data-booking-cancel-yes]")) { e.target.disabled = true; bookingDo({ do: "cancel", id: card.dataset.bookingCard }); }
});
addEventListener("keydown", (e) => {
  const stone = e.target.closest?.(".au-stone[data-booking]");
  if (stone && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openBooking(stone.dataset.booking, { scroll: true }); }
});
document.addEventListener("submit", (e) => {
  const f = e.target;
  if (f.matches("[data-booking-add]")) {
    e.preventDefault();
    bookingDo({ do: "add", account: f.account.value, type: f.type.value, date: f.date.value, time: f.time.value, note: f.note.value });
  } else if (f.matches("[data-booking-move]")) {
    e.preventDefault();
    bookingDo({ do: "move", id: f.closest("[data-booking-card]").dataset.bookingCard, date: f.date.value, time: f.time.value });
  }
});
// what buyers can book: saved the moment a box changes
document.addEventListener("change", async (e) => {
  const form = e.target.closest?.("[data-booking-types]");
  if (!form) return;
  const said = $("[data-types-said]");
  const picked = [...form.querySelectorAll("input[name=type]:checked")].map((i) => i.value);
  const { status, data } = await api("POST", { bookingTypes: picked });
  if (status === 401) return showSignin();
  if (status === 200) {
    view = data.view;
    // the form keeps its place; the new list of types reaches Add a booking
    const sel = $("[data-booking-add] select[name=type]");
    if (sel) sel.innerHTML = view.audience.types.map((t) => `<option>${t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))}</option>`).join("");
  } else e.target.checked = !e.target.checked;
  if (said) said.textContent = status === 200 ? "Saved." : (data.say ?? "That didn't save. Try it again.");
});

// ── Ask Hubris (task 7g): the bar under every room; the answer opens above it ──
async function ask(question) {
  const panel = $("[data-ask-panel]");
  if (!panel || !question.trim()) return;
  panel.hidden = false;
  panel.innerHTML = `<p class="ask-q">Reading your files for that.</p>`;
  const { status, data } = await api("POST", { ask: question });
  if (status === 401) return showSignin();
  panel.innerHTML = status === 200 ? askAnswer(data.ask) : `<p class="ask-q">${(data.say ?? "That didn't go through. Ask me again.").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))}</p>`;
}
document.addEventListener("submit", (e) => {
  if (!e.target.matches("[data-ask-form]")) return;
  e.preventDefault();
  ask(e.target.q.value);
});
document.addEventListener("click", (e) => {
  if (e.target.closest?.("[data-ask-close]")) { const p = $("[data-ask-panel]"); if (p) p.hidden = true; return; }
  const mic = e.target.closest?.("[data-ask-mic]");
  if (!mic) return;
  // the owner speaks the question; the browser turns it into words, and it is asked as typed
  const Listen = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Listen) return;
  const ear = new Listen();
  ear.lang = "en-US";
  ear.interimResults = false;
  mic.classList.add("is-listening");
  ear.onresult = (ev) => {
    const words = ev.results[0]?.[0]?.transcript ?? "";
    const field = $("#ask-q");
    if (field) field.value = words;
    ask(words);
  };
  ear.onend = () => mic.classList.remove("is-listening");
  ear.start();
});
// the microphone shows only where the browser can listen
function micReady() { if (window.SpeechRecognition || window.webkitSpeechRecognition) document.querySelectorAll("[data-ask-mic]").forEach((m) => { m.hidden = false; }); }

let resizing;
addEventListener("resize", () => { clearTimeout(resizing); resizing = setTimeout(draw, 150); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => { /* installs later */ });
open();

// ── YOUR ORDERING PAGE (task 11c): turn it on, share or revoke a buyer's link, out of stock, the orders file ──
async function orderingDo(ordering) {
  const sections = [...document.querySelectorAll("[data-ordering] details")].map((d) => d.open);
  const { status, data } = await api("POST", { ordering });
  if (status === 401) return showSignin();
  if (status === 200) {
    view = data.view; draw();
    // a redraw keeps the panel's open sections open
    document.querySelectorAll("[data-ordering] details").forEach((d, i) => { if (sections[i]) d.open = true; });
  }
  const said = $("[data-ordering-said]");
  if (said) said.textContent = status === 200 ? (data.said ?? "") : (data.say ?? "That didn't go through. Try it again.");
  return status === 200 ? data : null;
}
// ── Type an order for me (lib/text_order.js): the draft lives here, so a redraw of the room never loses it ──
let paste = null;   // { text, draft } while the owner checks it, { placed, reply } once it is in
function pasteDraw() {
  const slot = $("[data-paste-draft]");
  if (!slot) return;
  const box = $("[data-paste-read] textarea");
  if (box && paste?.text && !box.value) box.value = paste.text;
  const ex = $("[data-paste-example]");
  if (ex) ex.hidden = Boolean(paste?.draft || paste?.placed);
  slot.innerHTML = !paste?.draft && !paste?.placed ? "" : paste.placed ? placedCard(paste.placed, paste.reply) : draftCard(paste.draft, view?.paste?.accounts ?? []);
}
function pasteSay(words) {
  const el = $("[data-paste-said]");
  if (el) el.textContent = words;
  else { const slot = $("[data-paste-draft]"); if (slot) { slot.innerHTML = `<p class="ow-note"></p>`; slot.firstChild.textContent = words; } }
}
function pasteRecount() {
  const d = paste.draft;
  d.total = totalOf(d.lines);
  d.reply = replyFor(d.lines, { delivery: d.delivery, sign: d.sign, link: d.link, ask: d.ask, unread: d.unread });
}
async function pasteRead(account = null) {
  const text = paste?.text ?? "";
  const { status, data } = await api("POST", { textOrder: { do: "read", text, ...(account ? { account } : {}) } });
  if (status !== 200) return pasteSay(data.say ?? "That didn't read. Try it again.");
  paste = { text, draft: data.draft };
  pasteDraw();
}
document.addEventListener("submit", (e) => {
  const f = e.target.closest?.("[data-paste-read]");
  if (!f) return;
  e.preventDefault();
  paste = { text: f.text.value };
  pasteRead();
});
document.addEventListener("change", (e) => {
  if (!paste?.draft) return;
  const pick = e.target.closest?.("[data-paste-account]");
  if (pick) return void pasteRead(pick.value);
  const q = e.target.closest?.("[data-paste-qty]");
  if (!q) return;
  const l = paste.draft.lines[Number(q.dataset.pasteQty)];
  const n = Math.round(Number(q.value));
  if (l && n >= 1 && n <= 999) { l.qty = n; l.from = "said"; }
  pasteRecount();
  pasteDraw();
});
document.addEventListener("click", async (e) => {
  const t = e.target.closest?.("[data-paste-drop],[data-paste-pick],[data-paste-skip],[data-paste-copy],[data-paste-place],[data-paste-again]");
  if (!t || !paste) return;
  const d = paste.draft;
  if (t.dataset.pasteDrop != null && d) { d.lines.splice(Number(t.dataset.pasteDrop), 1); pasteRecount(); return pasteDraw(); }
  if (t.dataset.pastePick != null && d) {
    const [i, j] = t.dataset.pastePick.split(":").map(Number);
    const a = d.ask[i], o = a?.options[j];
    if (!o) return;
    d.ask.splice(i, 1);
    if (!d.lines.some((l) => l.item === o.item)) d.lines.push({ item: o.item, name: o.name, qty: a.qty ?? o.usual, cents: o.cents, from: a.qty ? "said" : "usual", first: o.first });
    pasteRecount();
    return pasteDraw();
  }
  if (t.dataset.pasteSkip != null && d) {
    const a = d.ask.splice(Number(t.dataset.pasteSkip), 1)[0];
    if (a && !d.unread.includes(a.said)) d.unread.push(a.said);
    pasteRecount();
    return pasteDraw();
  }
  if (t.dataset.pasteCopy != null) {
    const words = paste.placed ? paste.reply : d?.reply;
    try { await navigator.clipboard.writeText(words); pasteSay("Copied. Paste it into your reply to them."); } catch { pasteSay("Select the reply above and copy it."); }
    return;
  }
  if (t.dataset.pasteAgain != null) {
    paste = null;
    pasteDraw();
    const box = $("[data-paste-read] textarea");
    if (box) { box.value = ""; box.focus(); }
    return;
  }
  if (t.dataset.pastePlace != null && d) {
    if (d.ask.length) return pasteSay("Pick which one first, or Neither.");
    t.disabled = true;
    const { status, data } = await api("POST", { textOrder: { do: "place", account: d.account, lines: d.lines.map((l) => ({ item: l.item, qty: l.qty })) } });
    t.disabled = false;
    if (status !== 200) return pasteSay(data.say ?? "That didn't go through. Try it again.");
    paste = { placed: data.placed, reply: d.reply };
    if (data.view) { view = data.view; draw(); } else pasteDraw();
  }
});
document.addEventListener("submit", (e) => {
  const f = e.target.closest?.("[data-ordering-on]");
  if (!f) return;
  e.preventDefault();
  orderingDo({ do: "on", days: [...f.querySelectorAll("[name=days]:checked")].map((i) => Number(i.value)),
    cutoff: f.cutoff.value, phone: f.phone.value, postal: f.postal.value, hidden: [...f.querySelectorAll("[name=hidden]:checked")].map((i) => i.value) });
});
document.addEventListener("click", async (e) => {
  const share = e.target.closest?.("[data-order-share]");
  if (share) {
    const data = await orderingDo({ do: "link", account: share.dataset.orderShare });
    if (!data?.link) return;
    const said = $("[data-ordering-said]");
    // the owner sends it from their own phone: the share sheet, or the link copied to paste into a text
    try {
      if (navigator.share) { await navigator.share({ title: data.link.account, text: data.link.text }); if (said) said.textContent = `Shared with ${data.link.account}.`; }
      else { await navigator.clipboard.writeText(data.link.text); if (said) said.textContent = `Copied. Paste it into a text to ${data.link.account}.`; }
      api("POST", { shared: data.link.account });
    } catch { if (said) said.textContent = data.link.url; }
    return;
  }
  const revoke = e.target.closest?.("[data-order-revoke]");
  if (revoke) {
    if (!confirm(`Stop ${revoke.dataset.orderRevoke}'s link? They'll need a new one to order here.`)) return;
    return orderingDo({ do: "revoke", account: revoke.dataset.orderRevoke });
  }
  // a buyer's standing order, stopped by the owner (task 15b)
  const stop = e.target.closest?.("[data-standing-stop]");
  if (stop) {
    if (!confirm(`Stop ${stop.dataset.account}'s standing order? Nothing more goes in from it.`)) return;
    return orderingDo({ do: "standing_stop", id: stop.dataset.standingStop });
  }
  const out = e.target.closest?.("[data-order-out]");
  if (out) return orderingDo({ do: "out", item: out.dataset.orderOut, out: out.getAttribute("aria-pressed") !== "true" });
  if (e.target.closest?.("[data-orders-export]")) {
    const s = await session();
    if (!s) return showSignin(sitLoad() ? SIGN_IN_FIRST : undefined);
    const said = $("[data-ordering-said]");
    try {
      const res = await fetch("/api/owner?orders=csv", { headers: { authorization: `Bearer ${s.access_token}` } });
      if (!res.ok) throw new Error("no file");
      const url = URL.createObjectURL(await res.blob());
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "ordering-page-orders.csv";
      const link = Object.assign(document.createElement("a"), { href: url, download: name });
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      if (said) said.textContent = `Saved as ${name}. Import it into your invoicing software.`;
    } catch { if (said) said.textContent = "The orders didn't download. Try again in a minute."; }
  }
});

// ── Connect your LLM (task 13b): the key for the owner's own LLM, shown once and kept only in this page ──
let mcpLast = null;
function mcpShow() {
  const d = $("[data-mcp-dialog]");
  if (!d) return;
  if (mcpLast) {
    const m = $("[data-mcp-made]", d); m.innerHTML = mcpMade(mcpLast); m.hidden = false;
    const make = $("[data-mcp-make]", d); if (make) make.textContent = "Make a new key";
  }
  if (!d.open) d.showModal();
}
document.addEventListener("click", async (e) => {
  if (e.target.closest?.("[data-mcp-open]")) return mcpShow();
  if (e.target.closest?.("[data-mcp-close]")) return $("[data-mcp-dialog]")?.close();
  const said = $("[data-mcp-said]");
  if (e.target.closest?.("[data-mcp-make]")) {
    if (mcpLast && !confirm("Make a new key? The one ChatGPT or Claude uses now stops working.")) return;
    const { status, data } = await api("POST", { mcp: { do: "key" } });
    if (status === 401) return showSignin();
    if (status !== 200) { if (said) said.textContent = data.say ?? "No key was made. Try again in a minute."; return; }
    mcpLast = data.mcp;
    mcpShow();
    if (said) said.textContent = data.mcp.said;
    return;
  }
  const stockCopy = e.target.closest?.("[data-stock-copy]");
  if (stockCopy) {
    const say = stockCopy.closest("[data-stock]")?.querySelector("[data-stock-said]");
    try { await navigator.clipboard.writeText(stockCopy.dataset.stockCopy); if (say) say.textContent = "Copied. Paste it into an email to the supplier."; }
    catch { if (say) say.textContent = "Select the order above and copy it."; }
    return;
  }
  const copy = e.target.closest?.("[data-mcp-copy]");
  if (copy) {
    try { await navigator.clipboard.writeText(copy.dataset.mcpCopy); if (said) said.textContent = "Copied."; }
    catch { if (said) said.textContent = "Select the line and copy it."; }
    return;
  }
  if (e.target.closest?.("[data-mcp-download]") && mcpLast) {
    const url = URL.createObjectURL(new Blob([mcpLast.setup.text], { type: "text/markdown" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: mcpLast.setup.name });
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    if (said) said.textContent = `Saved as ${mcpLast.setup.name}. Give it to ChatGPT or Claude.`;
    return;
  }
  if (e.target.closest?.("[data-mcp-off]")) {
    if (!confirm("Turn the key off? ChatGPT or Claude stops reading your business until you make a new key.")) return;
    const { status, data } = await api("POST", { mcp: { do: "off" } });
    if (status === 401) return showSignin();
    if (status === 200) { mcpLast = null; const m = $("[data-mcp-made]"); if (m) { m.innerHTML = ""; m.hidden = true; } }
    if (said) said.textContent = status === 200 ? data.mcp.said : (data.say ?? "That didn't go through. Try it again.");
  }
});
