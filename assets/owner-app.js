// The owner app in the browser (docs/build/SPEC.md section 10, task 7a): sign in with the magic link,
// keep the session (the same one the portal keeps), ask /api/owner for Home and draw it with
// lib/owner_page.js, and send a dropped or chosen file to be read at once. Until the owner opens their
// tree it is the setup screen (task 7b): each panel's answer is sent as it is given.
import { ownerPage } from "/lib/owner_page.js";

const SUPABASE_URL = "https://cgqvdnhgbfxikzdqqaws.supabase.co";
const SUPABASE_KEY = "sb_publishable_byrEWlQDgM9fDW-2bwIA3w_XA0mrg5X";
const KEY = "hubricon_session";
const $ = (s, el = document) => el.querySelector(s);

// ── the session: kept on this device and renewed, so the owner stays signed in ──
const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s?.access_token ? s : null; } catch { return null; } };
const forget = () => { try { localStorage.removeItem(KEY); } catch { /* private mode */ } };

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
    const renewed = { access_token: d.access_token, refresh_token: d.refresh_token || s.refresh_token, expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600) };
    save(renewed);
    return renewed;
  } catch { forget(); return null; }
}

// ── signing in ──
function showSignin(said = "") {
  $("#app").innerHTML = "";
  $("#signin").hidden = false;
  $("#signin-said").textContent = said;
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

// ── Home ──
let view = null;
function sizes() {
  const phone = innerWidth <= 760;
  const width = Math.round(Math.min(1120, innerWidth - (phone ? 24 : 72 + 64)));
  return { phone, width, height: Math.round(width * (phone ? 1.9 : 0.69)) };
}
function draw() {
  if (!view) return;
  $("#signin").hidden = true;
  $("#app").innerHTML = ownerPage(view, { room: "home", ...sizes() });
  document.title = `${view.business || "Your tree"} · Hubricon`;
}

async function api(method, body) {
  const s = await session();
  if (!s) return { status: 401 };
  const res = await fetch("/api/owner", {
    method, headers: { authorization: `Bearer ${s.access_token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch { /* a page, not JSON */ }
  return { status: res.status, data };
}

async function open() {
  const { status, data } = await api("GET");
  if (status === 401) return showSignin();
  if (status !== 200) return showSignin(data.say ?? "Your tree didn't open. Try again in a minute.");
  view = data.view;
  draw();
}

// ── a file, chosen or dropped anywhere on the tree ──
const KIND = { invoices: "invoices", bills: "supplier bills", statement: "bank statement" };
async function send(file) {
  const said = $("[data-said]");
  const line = $("[data-live]");
  const count = $("[data-count]");
  if (line) line.textContent = `Reading ${file.name}.`;
  $(".ow-pulse")?.classList.add("is-reading");
  const text = await file.text();
  // beside the seedling, the lines of the file as Hubris takes them in
  const lines = Math.max(0, text.split(/\r?\n/).filter((l) => l.trim()).length - 1);
  if (count) count.textContent = `READING ${lines.toLocaleString("en-US")} LINES`;
  const { status, data } = await api("POST", { file: { name: file.name, text } });
  if (status === 401) return showSignin();
  if (status !== 200) {
    $(".ow-pulse")?.classList.remove("is-reading");
    if (line) line.textContent = view.line;
    if (count) count.textContent = "";
    if (said) said.textContent = data.say ?? "That didn't go through. Try it again.";
    return;
  }
  view = data.view;
  draw();
  $("[data-said]").textContent = `I read ${data.read.lines.toLocaleString("en-US")} lines of your ${KIND[data.read.kind]}.`;
  const c = $("[data-count]");
  if (c) c.textContent = `${data.read.lines.toLocaleString("en-US")} LINES READ`;
}

// ── setup's answers: the bank panel, the house rules, a panel left for later, and "Open my tree" ──
async function answer(body) {
  const said = $("[data-said]");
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

let resizing;
addEventListener("resize", () => { clearTimeout(resizing); resizing = setTimeout(draw, 150); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => { /* installs later */ });
open();
