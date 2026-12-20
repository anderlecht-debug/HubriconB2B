// The owner app in the browser (docs/history/SPEC.md section 10, task 7a): sign in with the magic link, or with the
// business's Google or Microsoft account once Hagen switches them on (lib/sign_in.js, 2026-12-18), keep the session on this device, ask /api/owner for Home and draw it with
// lib/owner_page.js, and send a dropped or chosen file to be read at once. Until the owner opens their
// tree it is the setup screen (task 7b): each panel's answer is sent as it is given. Two tabs (2026-12-19) along the top
// bar: Today and Built, with Settings and signing out behind the person's initial.
// There is no Ask box, and nothing here needs an AI: the lists in Built are proposed and kept with a tap (2026-12-13);
// an owner who uses an AI connects it in Settings to ask for more.
import { alertsPanel, mcpMade, ownerPage, planPanel } from "/lib/owner_page.js";
import { carryWhen, KEPT, keptDo } from "/lib/carry.js";
import { beat, breathe, calmNow } from "/lib/motion.js";
import { EVENT_MS, actedLine, eventsBetween, seenOf, stepsOf } from "/lib/tree_events.js";
import { treeCamera } from "/assets/owner-tree.js";
import { authorizeUrl, fromAddress, offered } from "/lib/sign_in.js";
import { hubrisState } from "/lib/hubris_state.js";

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

// back from the emailed link or a provider: the session is kept, a refusal is said on the sign-in screen, and the
// address is cleaned either way (the provider's own token in it is never read)
const arrived = fromAddress(location.hash, location.search);
if (arrived?.session) { save(arrived.session); sitForget(); }
if (arrived) history.replaceState(null, "", location.pathname);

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
let signinSay = arrived?.say ?? "";   // what the server said when a sitting ended, or why a sign-in came back refused
function showSignin(said = signinSay) {
  $("#app").innerHTML = "";
  $("#signin").hidden = false;
  $("#signin-said").textContent = said;
  // in a sitting the tree is one press away: signing in is only for what a sitting can't do
  $("#signin-back").hidden = !sitLoad();
  showProviders();
}
// Google and Microsoft show only once Supabase says they are switched on; until then, and if it can't be asked, the
// emailed link is the way in, as before
let providersAsked = false;
async function showProviders() {
  if (providersAsked) return;
  providersAsked = true;
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } });
    if (!res.ok) return;
    const on = offered(await res.json());
    for (const p of on) $(`[data-provider="${p.id}"]`).hidden = false;
    $("#signin-with").hidden = !on.length;
  } catch { /* the emailed link still works */ }
}
$("#signin-with").addEventListener("click", (e) => {
  const button = e.target.closest?.("[data-provider]");
  if (button) location.assign(authorizeUrl(SUPABASE_URL, button.dataset.provider, `${location.origin}/app`));
});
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
    said.textContent = "I couldn't send it to that address. Check it, or write to us.";
  }
});

// ── what the owner has seen of Home, kept on this device (task 16b): each change plays once, the first time ──
const SEEN = "hubricon_seen";
const seenKey = (v) => `${SEEN}:${v.business || "tree"}`;
const seenLoad = (v) => { try { return JSON.parse(localStorage.getItem(seenKey(v))); } catch { return null; } };
const seenSave = (v) => { try { localStorage.setItem(seenKey(v), JSON.stringify(seenOf(v))); } catch { /* private mode */ } };

// ── Home ──
let view = null;
// #home, #built, #wiring, or #account=<name> (an old #yours or #record opens Built): an account's page is the tree zoomed in on its branch (task 7d)
const accountNow = () => (location.hash.startsWith("#account=") ? decodeURIComponent(location.hash.slice(9)) : null);
const WAS = { yours: "built", record: "built" };
// #business, or #business?thing=customer&key=..., or #business?q=...: Your business, one screen of the map (lib/owner_business.js)
const businessNow = () => (/^#business(\?|$)/.test(location.hash) ? location.hash.slice(9).replace(/^\?/, "") : null);
const roomNow = () => { const r = accountNow() ? "account" : businessNow() != null ? "business" : (location.hash.slice(1) || "home").replace(/[^a-z]/g, ""); return WAS[r] ?? r; };
/** A screen of the map is drawn on the server from the owner's own files; the view carries it while it is open. */
async function loadBusiness() {
  const { status, data } = await api("GET", null, `?business=${encodeURIComponent(businessNow() ?? "")}`);
  if (status === 401) { showSignin(); return false; }
  if (status === 200 && view) view = { ...view, businessMap: { html: data.html } };
  return status === 200;
}
function sizes() {
  const phone = innerWidth <= 760;
  const width = Math.round(Math.min(1120, innerWidth - (phone ? 24 : 64)));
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
  document.title = "Hubricon.com";
  if (roomNow() === "wiring") { loadPlan(); loadAlerts(); }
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
  // signed in with an account no business is linked to (a personal address, say): forget it, so the next try is clean
  if (status === 403 && !sitLoad()) forget();
  if (status !== 200) return showSignin(data.say ?? "Your tree didn't open. Try again in a minute.");
  view = data.view;
  draw();
  carryIn();
  // opened straight on the map: the business screen follows the first draw
  if (businessNow() != null && await loadBusiness()) draw();
}

// ── a file, chosen or dropped anywhere on the tree ──
const KIND = { invoices: "invoices", bills: "supplier bills", statement: "bank statement" };
// while a file is read the ring draws round and the state beside it says so (lib/hubris_state.js)
function reading(name) {
  $(".ow-pulse")?.classList.add("is-reading");
  const st = $("[data-state-said]");
  if (st) st.textContent = `Reading ${name}.`;
}
async function send(file) {
  const line = $("[data-live]");
  if (line) line.textContent = `Reading ${file.name}.`;
  reading(file.name);
  return read(file.name, await file.text());
}
/** One file's text to Hubris, and what it read said back. True once the server has answered it, whatever it said. */
async function read(name, text, { sittingOnly = false, picks = null } = {}) {
  $(".ow-pick")?.remove();
  const said = $("[data-said]");
  const line = $("[data-live]");
  const count = $("[data-count]");
  if (line) line.textContent = `Reading ${name}.`;
  reading(name);
  // under the steps, the lines of the file as Hubris takes them in
  const lines = Math.max(0, text.split(/\r?\n/).filter((l) => l.trim()).length - 1);
  if (count) count.textContent = `READING ${lines.toLocaleString("en-US")} LINES`;
  let status = 0, data = {};
  try { ({ status, data } = await api("POST", { file: { name, text, ...(picks ? { picks } : {}) } }, "", { sittingOnly })); } catch { /* the request never arrived */ }
  if (status === 401) { showSignin(); return true; }
  if (status !== 200) {
    $(".ow-pulse")?.classList.remove("is-reading");
    const st = $("[data-state-said]");
    if (st) st.textContent = hubrisState(view).words;
    if (line) line.textContent = view.line;
    if (count) count.textContent = "";
    if (said) said.textContent = data.say ?? "That didn't go through. Try it again.";
    // a file that only needs to be told which column is which: the owner says, once, and every file after reads by it
    if (data.pick && !sittingOnly) askColumns(name, text, data.pick);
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

const COLUMN = { who: "the customer", when: "the invoice date", what: "the product", cents: "the amount of the line" };
const escHtml = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function askColumns(name, text, pick) {
  const at = $("[data-said]");
  if (!at || !pick?.missing?.length) return;
  const form = document.createElement("form");
  form.className = "ow-pick";
  form.innerHTML = pick.missing.map((k) => `<label class="ob-in"><span class="ob-in-l">Which column is ${escHtml(COLUMN[k] ?? k)}?</span><select name="${escHtml(k)}" required><option value="">Choose a column</option>${pick.headings.map((h) => `<option>${escHtml(h)}</option>`).join("")}</select></label>`).join("")
    + `<div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">Read it</button></div>`;
  at.after(form);
  form.addEventListener("submit", (e) => { e.preventDefault(); read(name, text, { picks: Object.fromEntries(new FormData(form)) }); });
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

// ── moving between rooms, and Today's moves (task 7c) ──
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
  if (businessNow() != null) await loadBusiness();
  draw({ glide: true });
  scrollTo(0, 0);
});
addEventListener("keydown", (e) => {
  // Escape closes the company menu first, then leaves an account's page
  const menu = $("[data-menu][open]");
  if (e.key === "Escape" && menu) { menu.open = false; menu.querySelector("summary")?.focus(); return; }
  if (e.key === "Escape" && accountNow()) location.hash = "home";
});
// the company menu closes on a click anywhere else, and on choosing anything in it
document.addEventListener("click", (e) => {
  const menu = $("[data-menu][open]");
  if (menu && (!menu.contains(e.target) || e.target.closest("a"))) menu.open = false;
});
// signing out: this device forgets the session and any sitting, Supabase is told the session is over, and the sign-in
// screen says so
document.addEventListener("click", async (e) => {
  if (!e.target.closest?.("[data-sign-out]")) return;
  const s = load();
  forget();
  sitForget();
  view = null;
  if (s?.access_token) {
    fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: "POST", headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${s.access_token}` } }).catch(() => {});
  }
  history.replaceState(null, "", location.pathname);
  showSignin("You're signed out on this device.");
});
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
  // a move's Yes, Not now or Stop this, answered where it stands
  const a = e.target.closest?.("[data-answer]");
  if (a) { a.disabled = true; answer({ answer: { call: a.dataset.call, do: a.dataset.answer } }); return; }
  // what it brought in, at the foot of Built (task 7e): a row opens its certificate
  const head = e.target.closest?.("[data-vd-open]");
  if (head) { openCert(head.dataset.vdOpen, { toggle: true }); return; }
  if (e.target.closest?.("[data-download]")) { download(); return; }
  // Settings (task 7f): YOUR PLAN's three links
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
function openCert(id, { toggle = false } = {}) {
  const head = document.querySelector(`[data-vd-open="${CSS.escape(id)}"]`);
  const cert = document.getElementById(`cert-${id}`);
  if (!head || !cert) return;
  const open = toggle ? head.getAttribute("aria-expanded") !== "true" : true;
  head.setAttribute("aria-expanded", String(open));
  cert.hidden = !open;
  document.querySelectorAll("[data-vd-row].is-lit").forEach((el) => el.classList.remove("is-lit"));
  if (open) document.querySelector(`[data-vd-row="${CSS.escape(id)}"]`)?.classList.add("is-lit");
}
// "Download the proof": every sealed call, the checker and how to run it, as one .zip
async function download() {
  const said = $("[data-download-said]");
  const s = await session();
  if (!s) return showSignin(sitLoad() ? SIGN_IN_FIRST : undefined);
  if (said) said.textContent = "Packing the proof…";
  try {
    const res = await fetch("/api/owner?record=download", { headers: { authorization: `Bearer ${s.access_token}` } });
    if (!res.ok) throw new Error("not packed");
    const url = URL.createObjectURL(await res.blob());
    const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "hubricon-proof.zip";
    const link = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    if (said) said.textContent = `Saved as ${name}. This file is yours. It carries its own checker.`;
  } catch {
    if (said) said.textContent = "The proof didn't download. Try again in a minute.";
  }
}

// ── Built (docs/build/OWN.md; ready on day one, docs/build/FDE.md): a list ready for the owner kept, and a list taken out ──
document.addEventListener("click", async (e) => {
  // Keep: the request names the proposal by its key alone; the server works the list out again from the owner's own files
  const keep = e.target.closest?.("[data-own-keep]");
  if (keep) {
    keep.disabled = true;
    const { status, data } = await api("POST", { own: { do: "keep", key: keep.dataset.ownKeep } });
    if (status === 401) return showSignin();
    if (status === 200) { view = data.view; draw(); }
    else keep.disabled = false;
    const said = $("[data-yours-said]");
    if (said) said.textContent = status === 200 ? data.said : (data.say ?? "That didn't go through. Try it again.");
    return;
  }
  const drop = e.target.closest?.("[data-own-drop]");
  if (drop) {
    if (!confirm(`Take out ${drop.dataset.ownDrop}? It stops showing on Today.`)) return;
    drop.disabled = true;
    const { status, data } = await api("POST", { own: { do: "drop", name: drop.dataset.ownDrop } });
    if (status === 401) return showSignin();
    if (status === 200) { view = data.view; draw(); }
    else drop.disabled = false;
    const said = $("[data-yours-said]");
    if (said) said.textContent = status === 200 ? data.said : (data.say ?? "That didn't go through. Try it again.");
  }
});

// ── Your gaps (lib/owner_gaps.js; docs/build/PROVING.md, round three): the owner says what their software leaves them
// doing by hand, in their own words, and takes one out. The server keeps the words as said and builds what it can ──
document.addEventListener("submit", async (e) => {
  const form = e.target.closest?.("[data-gap-form]");
  if (!form) return;
  e.preventDefault();
  const box = form.querySelector("[data-gap-words]"), button = form.querySelector("button[type=submit]");
  const words = box.value.trim();
  if (!words) { box.focus(); return; }
  button.disabled = true;
  const { status, data } = await api("POST", { gap: { do: "say", words } });
  if (status === 401) return showSignin();
  if (status === 200) { view = data.view; draw(); }
  else button.disabled = false;
  // the room was drawn again on a yes, so what was said goes in the new box's line; on a no the words stay to be mended
  const said = $("[data-gap-said]");
  if (said) said.textContent = status === 200 ? data.said : (data.say ?? "That didn't go through. Try it again.");
});
document.addEventListener("click", async (e) => {
  const out = e.target.closest?.("[data-gap-drop]");
  if (!out) return;
  if (!confirm("Take this one out of your gaps? A list you kept from it stays.")) return;
  out.disabled = true;
  const { status, data } = await api("POST", { gap: { do: "drop", id: out.dataset.gapDrop } });
  if (status === 401) return showSignin();
  if (status === 200) { view = data.view; draw(); }
  else out.disabled = false;
  const said = $("[data-gap-said]");
  if (said) said.textContent = status === 200 ? data.said : (data.say ?? "That didn't go through. Try it again.");
});

let resizing;
addEventListener("resize", () => { clearTimeout(resizing); resizing = setTimeout(draw, 150); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => { /* installs later */ });
open();

// ── Connect your AI (task 13b): the key for the owner's own AI, shown once and kept only in this page. With no key on,
// opening the panel makes it there and then (there is no separate "make a key" step); with one on, the panel says so and
// a new key is one more press, since a new key turns off the one their AI uses now ──
let mcpLast = null, mcpMaking = false, mcpOnNow = null;   // mcpOnNow: what this page did since the view was drawn
async function mcpKey() {
  const said = $("[data-mcp-said]");
  mcpMaking = true;
  const { status, data } = await api("POST", { mcp: { do: "key" } });
  mcpMaking = false;
  if (status === 401) return showSignin();
  if (status !== 200) {
    const state = $("[data-mcp-state]");
    if (state) state.textContent = "No key was made.";
    if (said) said.textContent = data.say ?? "No key was made. Try again in a minute.";
    return;
  }
  mcpLast = data.mcp; mcpOnNow = true;
  mcpShow();
  if (said) said.textContent = data.mcp.said;
}
function mcpShow() {
  const d = $("[data-mcp-dialog]");
  if (!d) return;
  if (mcpLast) {
    const m = $("[data-mcp-made]", d); m.innerHTML = mcpMade(mcpLast); m.hidden = false;
    const state = $("[data-mcp-state]", d); if (state) state.textContent = "Your key is made. Copy your address, or the step for your AI, now: it shows only here.";
    for (const b of d.querySelectorAll("[data-mcp-make], [data-mcp-off]")) b.hidden = false;
  }
  if (!d.open) d.showModal();
}
document.addEventListener("click", async (e) => {
  if (e.target.closest?.("[data-mcp-open]")) {
    mcpShow();
    // no key on, and none made in this page yet: make it now
    if (!mcpLast && !mcpMaking && !(mcpOnNow ?? $("[data-mcp-dialog]")?.dataset.mcpOn === "1")) await mcpKey();
    return;
  }
  if (e.target.closest?.("[data-mcp-close]")) return $("[data-mcp-dialog]")?.close();
  const said = $("[data-mcp-said]");
  if (e.target.closest?.("[data-mcp-make]")) {
    if (!confirm("Make a new key? The one your AI uses now stops working.")) return;
    return mcpKey();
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
    if (said) said.textContent = `Saved as ${mcpLast.setup.name}. Give it to your AI.`;
    return;
  }
  if (e.target.closest?.("[data-mcp-off]")) {
    if (!confirm("Turn the key off? Your AI stops reading your business until you make a new key.")) return;
    const { status, data } = await api("POST", { mcp: { do: "off" } });
    if (status === 401) return showSignin();
    if (status === 200) {
      mcpLast = null; mcpOnNow = false;
      const m = $("[data-mcp-made]"); if (m) { m.innerHTML = ""; m.hidden = true; }
      const d = $("[data-mcp-dialog]"); if (d) d.dataset.mcpOn = "0";
      const state = $("[data-mcp-state]"); if (state) state.textContent = "Not connected. Close this and press Connect your AI for a new key.";
      for (const b of document.querySelectorAll("[data-mcp-make], [data-mcp-off]")) b.hidden = true;
    }
    if (said) said.textContent = status === 200 ? data.mcp.said : (data.say ?? "That didn't go through. Try it again.");
  }
});

// ── Your business: the owner's yes or no to a join the map offers, and its search ──
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-join]");
  if (!b || b.disabled) return;
  b.disabled = true;
  const { status, data } = await api("POST", { join: { key: b.dataset.join, yes: b.dataset.joinYes === "1" } });
  if (status === 401) return showSignin();
  if (status === 200 && view) { view = { ...view, businessMap: { html: data.html } }; draw(); }
  const said = $("[data-join-said]");
  if (said) said.textContent = data.said ?? data.say ?? "";
  b.disabled = false;
});
// an action on one thing: the form's boxes go as they were filled, and the server checks them against the map
document.addEventListener("submit", async (e) => {
  const f = e.target.closest?.("form[data-act]");
  if (!f) return;
  e.preventDefault();
  const btn = f.querySelector("[type=submit]");
  if (btn) btn.disabled = true;
  const args = Object.fromEntries(new FormData(f));
  const { status, data } = await api("POST", { act: { name: f.dataset.act, kind: f.dataset.kind, key: f.dataset.key, args } });
  if (status === 401) return showSignin();
  if (status === 200 && view) { view = { ...view, businessMap: { html: data.html } }; draw(); }
  const out = status === 200 ? $(".om-obj-acts") : f.querySelector("[data-act-said]");
  if (out && status === 200) out.insertAdjacentHTML("afterend", `<p class="ow-note" role="status">${String(data.said ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c])}</p>`);
  else if (out) out.textContent = data.say ?? "That didn't keep. Try again in a minute.";
  if (btn) btn.disabled = false;
});
document.addEventListener("submit", (e) => {
  const f = e.target.closest?.("[data-business-search], .ob form[role=search]");
  if (!f) return;
  e.preventDefault();
  const q = String(new FormData(f).get("q") ?? "").trim();
  location.hash = q ? `business?q=${encodeURIComponent(q)}` : "business";
});
