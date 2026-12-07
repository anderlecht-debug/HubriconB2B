// hubricon.com/demo (docs/manual/DEMO.md): the demo Hagen shares on a Google Meet, built around the offer (the
// founder, 2026-12-07: "showing them the grand slam ... I want them to be wowed the entire time").
//
// Two windows of one browser move together: /demo is the one he shares, /demo#presenter the one he keeps (press P
// in the demo to open it). One arrow key moves both, one screen at a time. Where the talk stands (the screen, when
// its step began, who it is for, and what he typed) is kept on this device and passed between the two windows,
// so a window opened late or reloaded picks it up.
//
// Who it is for: a booked Meet's own (/demo?meet=<id>, from the Forest's booked panel, with this browser signed in
// to the Forest), which also brings the figures of a file they dropped and saves the answers to the learning room;
// or the address's (/demo?for=Trinity%20Produce%20Co.&first=Rosa&city=Plano); or what he types in the presenter.
// With none, the sample's own name. The figures are the sample's unless their own file sent some.
import { personalise } from "/lib/meet.js";
import { BEATS, answersOf, figuresFor, move, prospectOf, sayFor } from "/lib/demo.js";
import { demoStage, leftSay, presenterStrip } from "/lib/demo_page.js";
import { ownerPage } from "/lib/owner_page.js";
import { breathe, calmNow, glide, ease } from "/lib/motion.js";
import { forestApi } from "/assets/forest-session.js";

const $ = (s, el = document) => el.querySelector(s);
const params = new URLSearchParams(location.search);
const MEET = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.get("meet") ?? "") ? params.get("meet") : null;
const KEY = `hubricon_demo_${MEET ?? "practice"}`;
const calm = calmNow();
const role = () => (location.hash === "#presenter" ? "presenter" : "stage");
const fromAddress = prospectOf({ business: params.get("for") ?? "", first: params.get("first") ?? "", city: params.get("city") ?? "" });

let sample = null;        // assets/demo-henderson.json
let meet = null;          // a booked Meet's prospect and figures, when the Forest answered
let meetSay = "";         // why a booked Meet's own figures are not here, for the presenter
let talk = null;          // { pos, startedAt, answers, who, saved }
let room = null;          // a room of the sample app the prospect asked to see, on the shared window only
let shownPos = -1;        // the screen the shared window last drew in full, so motion plays once per arrival
let lastTotals = null;    // the stack's total on the screen before, so a growing total counts up from it

// ── the talk, kept on this device and passed between the two windows ──
const fresh = () => ({ pos: 0, startedAt: Date.now(), answers: {}, who: {}, saved: "" });
function loadTalk() {
  try { talk = JSON.parse(localStorage.getItem(KEY)); } catch { talk = null; }
  if (!talk || !Number.isInteger(talk.pos)) talk = fresh();
  talk.answers ??= {};
  talk.who = prospectOf(talk.who ?? {});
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
const figures = (v) => figuresFor(meet ?? {}, v.demo?.found ?? null);
function sizes() {
  const phone = innerWidth <= 760;
  const width = Math.round(Math.min(1280, innerWidth - (phone ? 24 : 96)));
  return { phone, width, height: Math.round(Math.min(innerHeight - 160, width * 0.69)) };
}
const ctx = (v) => ({ view: v, answers: talk.answers, figures: figures(v), who: who(), saved: talk.saved, left: leftSay(talk.pos, talk.startedAt),
  canSave: Boolean(meet), askWho: !meet, ...sizes() });

// ── drawing ──
function draw({ quiet = false } = {}) {
  if (!sample || !talk) return;
  const v = view();
  if (role() === "presenter") return drawPresenter(v, { quiet });
  document.body.classList.remove("dm-body-strip");
  const c = ctx(v);
  if (room) {
    $("#app").innerHTML = `<div class="is-viewing is-demo"><p class="fo-demo-tag" aria-label="Sample data">SAMPLE DATA${v.sample.city ? ` · ${v.sample.city.replace(/[<>&"]/g, "")}` : ""}</p>${ownerPage(v, { room, ...sizes() })}</div>`;
  } else if (quiet && BEATS[talk.pos].shows === "listen" && $(".dm-board")) {
    // the presenter is typing: only what changed on the board changes, so the rest stays still
    const next = document.createElement("div");
    next.innerHTML = demoStage(talk.pos, c);
    for (const el of next.querySelectorAll("[data-said]")) {
      const here = $(`[data-said="${el.dataset.said}"]`);
      if (here && here.innerHTML !== el.innerHTML) { here.innerHTML = el.innerHTML; here.className = el.className; }
    }
    const tag = next.querySelector(".dm-board > .ow-tag");
    if (tag) $(".dm-board > .ow-tag").textContent = tag.textContent;
  } else {
    const arrived = talk.pos !== shownPos;
    $("#app").innerHTML = demoStage(talk.pos, c);
    // each screen plays its arrival once: a redraw while typing, a resize or a reload draws it where it lands
    if (arrived && !quiet && !calm) $(".dm-stage")?.classList.add("v-play");
    shownPos = talk.pos;
    motion({ arrived: arrived && !quiet });
  }
  breathe($("#app [data-tree]"), { calm });
  breathe($("#app .ow-pulse"), { calm });
  for (const el of $("#app").querySelectorAll(".ow-main :is(button, input, select, textarea), .dm-phone :is(button, input)")) el.disabled = true;
  document.title = `${v.sample.business} · Hubricon`;
}

function drawPresenter(v, { quiet }) {
  document.body.classList.add("dm-body-strip");
  const c = ctx(v);
  // the strip keeps the field being typed in: only the lines that depend on what is typed change under it
  if (quiet && $(".dm-strip")?.contains(document.activeElement) && document.activeElement.matches("input")) {
    $("[data-say]").textContent = sayFor(talk.pos, talk.answers, c.figures, c.who);
    return;
  }
  $("#app").innerHTML = presenterStrip(talk.pos, c) + (meetSay ? `<p class="dm-small dm-meet-say">${meetSay}</p>` : "");
  document.title = `Presenter · ${v.sample.business}`;
}

// ── motion: the glide to the slipping branch, the rosette's thread, a total counting up ──
function motion({ arrived }) {
  const fig = $("[data-glide]");
  if (fig) {
    const svg = fig.querySelector("svg"), to = fig.dataset.to?.split(" ").map(Number);
    if (svg && to) {
      if (calm || !arrived) svg.setAttribute("viewBox", to.join(" "));
      else { svg.setAttribute("viewBox", `0 0 ${fig.dataset.w} ${fig.dataset.h}`); setTimeout(() => glide(svg, to, { calm }), 600); }
    }
  }
  if (arrived) $("[data-rosette]")?.classList.add("is-live");
  for (const el of document.querySelectorAll("[data-count][data-to]")) {
    const to = el.dataset.to.split(" ").map(Number);
    const from = el.dataset.from ? el.dataset.from.split(" ").map(Number) : arrived && BEATS[talk.pos].shows === "foundation" ? [0, 0] : lastTotals ?? [0, 0];
    count(el, arrived && !calm ? from : to, to);
  }
  const totals = $("[data-count][data-to]")?.dataset.to.split(" ").map(Number);
  if (totals) lastTotals = totals;
}
const dollars = (c) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
const said = ([low, high]) => (low === high ? dollars(low) : `${dollars(low)} to ${dollars(high)}`);
function count(el, from, to, ms = 1100) {
  if (from[0] === to[0] && from[1] === to[1]) { el.textContent = said(to); return; }
  const t0 = performance.now();
  const frame = (t) => {
    const u = Math.min(1, (t - t0) / ms), k = ease(u);
    // the figures move on whole $100s, as the stack rounds them, and land exactly on the total
    el.textContent = said(from.map((f, i) => (u >= 1 ? to[i] : Math.round((f + (to[i] - f) * k) / 10000) * 10000)));
    if (u < 1) requestAnimationFrame(frame);
  };
  el.textContent = said(from);
  requestAnimationFrame(frame);
}

// ── the presenter's typing reaches the shared window as it is typed ──
document.addEventListener("input", (e) => {
  if (role() !== "presenter") return;
  if (e.target.matches?.("[data-answer]")) talk.answers = { ...talk.answers, [e.target.name]: e.target.value };
  else if (e.target.matches?.("[data-who]")) talk.who = prospectOf({ ...talk.who, [e.target.name]: e.target.value });
  else return;
  talk.saved = "";
  share({ redraw: false });
  draw({ quiet: true });
});
setInterval(() => { const el = $("[data-left]"); if (el && talk && role() === "presenter") el.textContent = leftSay(talk.pos, talk.startedAt); }, 15000);

document.addEventListener("click", async (e) => {
  if (role() === "presenter") {
    const by = e.target.closest?.("[data-step-by]");
    if (by) { stepBy(Number(by.dataset.stepBy)); return; }
    if (e.target.closest?.("[data-clear]")) {
      if (!confirm("Start this demo over? What you typed in discovery is cleared.")) return;
      talk = { ...fresh(), who: talk.who };
      share();
      return;
    }
    if (!e.target.closest?.("[data-save-answers]") || !meet) return;
    const answers = answersOf(talk.answers);
    if (!answers.length) { $("[data-saved]").textContent = "Type an answer first."; return; }
    $("[data-saved]").textContent = "Saving.";
    const { status, data } = await forestApi("", { demoDone: { meet: MEET, answers } });
    talk.saved = status === 200 ? `Saved ${data.saved} answers to the Forest's learning room.` : (data.say ?? "That didn't save. Try it again.");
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
  const w = window.open(`${location.pathname}${location.search}#presenter`, `hubricon-presenter-${MEET ?? "practice"}`, "popup,width=380,height=1000,left=0,top=0");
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

// ── open ──
async function start() {
  loadTalk();
  // a name in the address is the one this demo is for: kept with the talk, so a presenter opened without it agrees
  if (Object.keys(fromAddress).length) { talk.who = { ...talk.who, ...fromAddress }; share({ redraw: false }); }
  const [screens, booked] = await Promise.all([
    fetch("/assets/demo-henderson.json").then((r) => r.json()),
    MEET ? forestApi(`?demo=${encodeURIComponent(MEET)}`) : Promise.resolve(null),
  ]);
  sample = screens;
  if (booked?.status === 200) meet = booked.data.demo;
  else if (MEET) {
    meetSay = booked?.status === 401 || booked?.status === 403
      ? "Sign in to the Forest in this browser to show their own file's figures and save the answers. Until then: the sample's figures, and the name you type."
      : "That Meet didn't open here. Showing the sample's figures and the name you type.";
  }
  draw();
  if (role() === "stage" && talk.pos === 0) hint(true);
}
addEventListener("resize", () => { if (role() === "stage") draw({ quiet: true }); });
start();
