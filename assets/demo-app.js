// hubricon.com/demo (docs/manual/DEMO.md): the demo Hagen shares on a Google Meet, built around the offer (the
// founder, 2026-12-07: "showing them the grand slam ... I want them to be wowed the entire time").
//
// Two windows of one browser move together: /demo is the one he shares, /demo#presenter the one he keeps (press P
// in the demo to open it). One arrow key moves both, one screen at a time. Where the talk stands (the screen, when
// its step began, who it is for, and what he typed) is kept on this device and passed between the two windows,
// so a window opened late or reloaded picks it up.
//
// Who it is for: a booked Meet's own (/demo?meet=<id>, from the private page's demos, with this browser signed
// in there), which also brings the figures of a file they dropped and saves the answers to it;
// or the address's (/demo?for=Trinity%20Produce%20Co.&first=Rosa&city=Plano); or what he types in the presenter.
// With none, the sample's own name. The figures are the sample's unless their own file sent some.
// With practice=1 it is a rehearsal (lib/rehearse.js), opened from the private page or sent to a closer: the same demo and
// presenter, marked Practice in both windows, its saving acted out, and with file=1 as if they had sent their invoices.
// Whose sample: their trade's (lib/trades.js), from the booked Meet's lead or the address's &trade=industrial;
// Henderson Supply's when there is none.
import { personalise } from "/lib/meet.js";
import { TRADES, demoFile } from "/lib/trades.js";
import { BEATS, answersOf, codeOf, figuresFor, move, payLink, prospectOf, sayFor, talkFor, withApplied } from "/lib/demo.js";
import { demoStage, leftSay, presenterStrip } from "/lib/demo_page.js";
import { ownerPage } from "/lib/owner_page.js";
import { EXAMPLE_ANSWERS, practiceFile } from "/lib/rehearse.js";
import { breathe, calmNow } from "/lib/motion.js";
import { adminApi } from "/assets/admin-api.js";

const $ = (s, el = document) => el.querySelector(s);
const params = new URLSearchParams(location.search);
const MEET = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.get("meet") ?? "") ? params.get("meet") : null;
const PRACTICE = !MEET && params.get("practice") === "1";
const TALK = MEET ?? (PRACTICE ? "rehearsal" : "practice");   // a rehearsal never carries into a demo given without a booking
const KEY = `hubricon_demo_${TALK}`;
const calm = calmNow();
const role = () => (location.hash === "#presenter" ? "presenter" : "stage");
const fromAddress = prospectOf({ business: params.get("for") ?? "", first: params.get("first") ?? "", city: params.get("city") ?? "" });
const TRADE = Object.hasOwn(TRADES, params.get("trade") ?? "") ? params.get("trade") : null;

let sample = null;        // the trade's sample screens (lib/trades.js demoFile)
let closer = false;       // this demo was asked for with a closer's own link, not Hagen's sign-in
let saving = false;       // one save at a time, so a double click keeps the answers once
let meet = null;          // a booked Meet's prospect and figures, when a door answered
let meetSay = "";         // why a booked Meet's own figures are not here, for the presenter
let talk = null;          // { pos, startedAt, answers, who, saved }
let room = null;          // a room of the sample app the prospect asked to see, on the shared window only
let shownPos = -1;        // the screen the shared window last drew in full, so motion plays once per arrival

// ── the talk, kept on this device and passed between the two windows ──
const fresh = () => ({ pos: 0, startedAt: Date.now(), answers: {}, who: {}, code: "", saved: "" });
function loadTalk() {
  try { talk = JSON.parse(localStorage.getItem(KEY)); } catch { talk = null; }
  if (!talk || !Number.isInteger(talk.pos)) talk = fresh();
  talk.answers ??= {};
  talk.who = prospectOf(talk.who ?? {});
  talk.code = codeOf(talk.code);
}
const channel = "BroadcastChannel" in window ? new BroadcastChannel(KEY) : null;
// a new screen from the other window arrives as one pressed here would, so the shared window plays it; typing is quiet
const heard = (next) => { const moved = next.pos !== talk?.pos; if (moved) room = null; talk = next; draw({ quiet: !moved }); };
if (channel) channel.onmessage = (e) => heard(e.data);
addEventListener("storage", (e) => { if (e.key === KEY && !channel) { const was = talk; loadTalk(); const next = talk; talk = was; heard(next); } });
function share({ redraw = true, quiet = false } = {}) {
  try { localStorage.setItem(KEY, JSON.stringify(talk)); } catch { /* private mode */ }
  channel?.postMessage(talk);
  if (redraw) draw({ quiet });
}
function stepBy(by) {
  const pos = move(talk.pos, by);
  room = null;
  if (pos === talk.pos) return draw();
  if (BEATS[pos].step !== BEATS[talk.pos].step) talk.startedAt = Date.now();
  talk.pos = pos;
  share();
}

// ── who it is for, and the figures ──
const who = () => (meet ? prospectOf(meet) : { ...fromAddress, ...talk.who });
const view = () => personalise(sample, who());
const figures = () => figuresFor(meet ?? (PRACTICE && params.get("file") === "1" ? { figures: practiceFile() } : {}));
function sizes() {
  const phone = innerWidth <= 760;
  const width = Math.round(Math.min(1280, innerWidth - (phone ? 24 : 96)));
  return { phone, width, height: Math.round(Math.min(innerHeight - 160, width * 0.69)) };
}
const ctx = (v) => ({ view: v, answers: talk.answers, figures: figures(v), who: who(), code: talk.code, saved: talk.saved, left: leftSay(talk.pos, talk.startedAt),
  canSave: Boolean(meet) || PRACTICE, practice: PRACTICE, askWho: !meet, payBase: location.origin, ...sizes() });

// ── drawing ──
function draw({ quiet = false } = {}) {
  if (!sample || !talk) return;
  const v = view();
  if (role() === "presenter") return drawPresenter(v, { quiet });
  document.body.classList.remove("dm-body-strip");
  const c = ctx(v);
  if (room) {
    $("#app").innerHTML = `<div class="is-viewing is-demo"><p class="dm-tag" aria-label="Sample data">SAMPLE DATA${v.sample.city ? ` · ${v.sample.city.replace(/[<>&"]/g, "")}` : ""}</p>${ownerPage(v, { room, ...sizes() })}</div>`;
  } else if (quiet && BEATS[talk.pos].shows === "listen" && $(".dm-board")) {
    // the presenter is typing: only what changed in the workspace changes (a row, a count, its name), so the rest stays still
    const next = document.createElement("div");
    next.innerHTML = demoStage(talk.pos, c);
    for (const el of next.querySelectorAll("[data-said]")) {
      const here = $(`[data-said="${el.dataset.said}"]`);
      if (here && (here.innerHTML !== el.innerHTML || here.className !== el.className)) { here.innerHTML = el.innerHTML; here.className = el.className; }
    }
    fit();
  } else {
    const arrived = talk.pos !== shownPos;
    $("#app").innerHTML = demoStage(talk.pos, c);
    fit();
    // each screen plays its arrival once: a redraw while typing, a resize or a reload draws it where it lands
    if (arrived && !quiet && !calm) $(".dm-stage")?.classList.add("v-play");
    shownPos = talk.pos;
  }
  if (PRACTICE && !$(".dm-tag.is-practice")) $("#app").insertAdjacentHTML("beforeend", `<p class="dm-tag is-practice">PRACTICE</p>`);
  breathe($("#app [data-tree]"), { calm });
  breathe($("#app .ow-pulse"), { calm });
  for (const el of $("#app").querySelectorAll(".ow-main :is(button, input, select, textarea)")) el.disabled = true;
  document.title = "Hubricon.com";
}

// a screen taller than the window (a small laptop, a long name, a long answer) is drawn smaller until it fits, so the
// presenter never scrolls mid-call; never under 70%, where the words stop being readable on a shared screen
const SMALLEST = 0.7;
function fit() {
  const el = $(".dm-stage");
  if (!el || innerWidth <= 760) return;
  let z = 1;
  el.style.removeProperty("--fit");
  for (let i = 0; i < 6; i++) {
    const tall = document.documentElement.scrollHeight;
    if (tall <= innerHeight + 1 || z <= SMALLEST) return;
    z = Math.max(SMALLEST, Math.floor(z * (innerHeight / tall) * 200) / 200);
    el.style.setProperty("--fit", z);
  }
}
document.fonts?.ready.then(() => { if (talk && sample && role() === "stage") fit(); });

function drawPresenter(v, { quiet }) {
  document.body.classList.add("dm-body-strip");
  const c = ctx(v);
  // the strip keeps the field being typed in: only the lines that depend on what is typed change under it
  if (quiet && $(".dm-strip")?.contains(document.activeElement) && document.activeElement.matches("input")) {
    $("[data-say]").textContent = sayFor(talk.pos, talk.answers, c.figures, c.who);
    const url = $("[data-paylink-url]");
    if (url) url.textContent = payLink(c.who, location.origin, c.code);
    return;
  }
  $("#app").innerHTML = presenterStrip(talk.pos, c) + (meetSay ? `<p class="dm-small dm-meet-say">${meetSay}</p>` : "");
  document.title = `Presenter · ${v.sample.business}`;
}

// ── the presenter's typing reaches the shared window as it is typed ──
document.addEventListener("input", (e) => {
  if (role() !== "presenter") return;
  if (e.target.matches?.("[data-answer]")) talk.answers = { ...talk.answers, [e.target.name]: e.target.value };
  else if (e.target.matches?.("[data-who]")) talk.who = prospectOf({ ...talk.who, [e.target.name]: e.target.value });
  else if (e.target.matches?.("[data-pay-code]")) talk.code = codeOf(e.target.value);
  else return;
  talk.saved = "";
  share({ redraw: false });
  draw({ quiet: true });
});
setInterval(() => { const el = $("[data-left]"); if (el && talk && role() === "presenter") el.textContent = leftSay(talk.pos, talk.startedAt); }, 15000);

document.addEventListener("click", async (e) => {
  const next = role() !== "presenter" && e.target.closest?.(".dm-stage [data-step-by]");
  if (next) { hint(false); stepBy(Number(next.dataset.stepBy)); return; }
  if (role() === "presenter") {
    const by = e.target.closest?.("[data-step-by]");
    if (by) { stepBy(Number(by.dataset.stepBy)); return; }
    // the pay link for the Meet chat (api/pay.js): copied as it reads now, with who the demo is for
    if (e.target.closest?.("[data-copy-pay]")) {
      const link = payLink(who(), location.origin, talk.code), said = $("[data-pay-copied]");
      if (talk.code && talk.code.length < 6) { if (said) said.textContent = "That code isn't complete. It has six characters."; return; }
      try { await navigator.clipboard.writeText(link); if (said) said.textContent = PRACTICE ? "Copied. On a real demo you paste it in the Meet chat. This one has a made-up name, so don't send it." : "Copied. Paste it in the Meet chat."; }
      catch { if (said) said.textContent = "Couldn't copy here. Select the link above and copy it."; }
      return;
    }
    if (e.target.closest?.("[data-clear]")) {
      if (!confirm("Start this demo over? What you typed in discovery is cleared.")) return;
      talk = { ...fresh(), who: talk.who, from: talk.from };
      share();
      return;
    }
    if (PRACTICE && e.target.closest?.("[data-fill-answers]")) { talk.answers = { ...EXAMPLE_ANSWERS }; talk.saved = ""; share(); return; }
    if (!e.target.closest?.("[data-save-answers]") || !(meet || PRACTICE)) return;
    const answers = answersOf(talk.answers);
    if (!answers.length) { $("[data-saved]").textContent = "Type an answer first."; return; }
    if (PRACTICE) {
      talk.saved = `Practice: ${answers.length === 1 ? "one answer" : `${answers.length} answers`}, not saved. On a booked demo they go under Demos on the private page.`;
      share({ redraw: false });
      $("[data-saved]").textContent = talk.saved;
      return;
    }
    if (saving) return;
    saving = true;
    $("[data-saved]").textContent = "Saving.";
    const { status, data } = await door("", { demoDone: { meet: MEET, answers } }).finally(() => { saving = false; });
    talk.saved = status === 200 ? `${data.saved === 1 ? "One answer" : `${data.saved} answers`} saved. ${closer ? "Hagen sees them on the private page." : "They are on your page, under Demos."}` : (data.say ?? "That didn't save. Try it again.");
    share({ redraw: false });
    $("[data-saved]").textContent = talk.saved;
    return;
  }
  // on the shared window, the sample app's rail opens its rooms for a prospect who asks; an arrow key comes back
  const a = e.target.closest?.(".is-demo a[href^='#']");
  if (!a) return;
  e.preventDefault();
  const target = a.getAttribute("href").slice(1);
  room = target && !target.includes("=") && target !== "home" ? target : null;
  draw();
});

// ── keys: the arrows (and a clicker's page keys) in either window; P opens the presenter, F goes full screen ──
const typing = (el) => el?.matches?.("input, textarea, select");
addEventListener("keydown", (e) => {
  if (!talk || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
  const by = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, " ": 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key];
  if (by) { e.preventDefault(); hint(false); stepBy(by); return; }
  if (role() !== "stage") return;
  if (e.key === "p" || e.key === "P") { e.preventDefault(); hint(false); openPresenter(); }
  else if (e.key === "f" || e.key === "F") {
    e.preventDefault();
    hint(false);
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }
});
function openPresenter() {
  const w = window.open(`${location.pathname}${location.search}#presenter`, `hubricon-presenter-${TALK}`, "popup,width=380,height=1000,left=0,top=0");
  w?.focus();
}
addEventListener("hashchange", () => draw());

// a first look at the keys, on the shared window, gone at the first key or after a few seconds
function hint(on) {
  $(".dm-hint")?.remove();
  if (!on) return;
  const el = document.createElement("p");
  el.className = calm ? "dm-hint" : "dm-hint v-play";
  el.innerHTML = "<kbd>P</kbd> your presenter · <kbd>F</kbd> full screen · <kbd>→</kbd> next";
  document.body.append(el);
  setTimeout(() => el.remove(), 7000);
}

// ── a booked demo's door: Hagen's sign-in where this browser has it, so what he saves is never put down to a closer; else
// the closer's own link, which assets/team-app.js keeps. The link is read again each time: a new one opened in this browser
// while the demo is running saves its answers ──
async function door(query, body = null) {
  const own = closer ? null : await adminApi(query, body);
  if (own && own.status !== 401 && own.status !== 403) return own;
  let link = null;
  try { link = localStorage.getItem("hubricon_closer_link"); } catch { /* private mode */ }
  if (!link) return own ?? { status: 401, data: { say: "Open your own page again from the link you were sent, then press this again." } };
  try {
    const r = await fetch(`/api/team${query}`, { method: body ? "POST" : "GET", headers: { "x-link": link, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    closer = true;
    return { status: r.status, data: await r.json().catch(() => ({})) };
  } catch { return { status: 0, data: { say: "You're offline. Press it again when you have a signal." } }; }
}
const NOT_HERE = " Until then: the sample's figures, and the name you type.";
const whyNot = (status) => (closer && status === 404 ? "This demo isn't on your page now. Ask Hagen who runs it."
  : closer && status === 401 ? "Your link was replaced. Open the new one you were sent, then open this demo again."
  : status === 401 || status === 403 ? "Closers: open this demo from your own page, in this same browser. Hagen: sign in at hubricon.com/admin first. Then their own file's figures show and the answers save."
  : "This demo didn't open here. Try it again in a minute.") + NOT_HERE;

// ── open ──
async function start() {
  loadTalk();
  // a name in the address is the one this demo is for: a talk kept for anyone else starts over, and the name is kept
  // with the talk, so a presenter opened without it agrees
  const opened = talkFor(talk, fromAddress, Date.now());
  if (opened !== talk) { talk = opened; share({ redraw: false }); }
  // a rehearsal for nobody in particular is nobody's, not the last one's
  if (PRACTICE && !Object.keys(fromAddress).length && talk.from) { talk = fresh(); share({ redraw: false }); }
  // an address that names a prospect or a trade sets the trade, so one demo's never carries into the next
  if (TRADE || Object.keys(fromAddress).length) { talk.trade = TRADE; share({ redraw: false }); }
  // a booked Meet's lead names its trade; else the address's or the talk's; the trade's sample, else Henderson's
  const booked = MEET ? await door(`?demo=${encodeURIComponent(MEET)}`) : null;
  const trade = (booked?.status === 200 ? booked.data.demo.trade : null) ?? talk.trade ?? null;
  sample = await fetch(demoFile(trade)).then((r) => r.json());
  if (booked?.status === 200) {
    meet = booked.data.demo;
    // a call booked on the site: their application's own words open the discovery, unless something was typed already
    if (meet.applied) { talk.answers = withApplied(talk.answers, meet.applied); share({ redraw: false }); }
  }
  else if (MEET) {
    meetSay = whyNot(booked?.status);
  }
  draw();
  if (role() === "stage" && talk.pos === 0) hint(true);
}
addEventListener("resize", () => { if (role() === "stage") draw({ quiet: true }); });
start();
