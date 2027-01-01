// A lead's, a rep's and a closer's page in the browser (/team#<token>). The private link is the way in: it is read from after the #,
// kept on this device so the page opens again from the bare address, and sent in a header, never in an address. A call
// marked shows the next number at once while it saves; one that did not save waits here and goes with the next.
import { closerPage } from "/lib/closers_page.js";
import { FLOW } from "/lib/caller.js";
import { keptSaid } from "/lib/flow_page.js";
import { keepWords, wordsOf } from "/lib/flow_words.js";
import { dialerCsv, morningNote } from "/lib/team.js";
import { inOrder, leadPage, openRows, repPage } from "/lib/team_page.js";

const $ = (s, el = document) => el.querySelector(s);
// a closer's link is kept under a name of its own, where a booked demo looks for it (assets/demo-app.js)
const KEY = "hubricon_team_link", CLOSER_KEY = "hubricon_closer_link", app = $("#app");
const kept = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (v, key = KEY) => { try { localStorage.setItem(key, v); } catch { /* private mode */ } } };
let link = "", view = null, unsaved = [];
// what the page holds for the call in progress: the step, what is open beside it, and the demo typed so far
const fresh = (over = {}) => ({ id: null, panel: null, step: 0, side: null, meet: {}, said: "", ...over });
let ui = fresh(), words = {}, wordsKept = true;   // words: this rep's own, for each step (lib/flow_words.js)
const store = () => { try { return localStorage; } catch { return null; } };

async function api(query = "", body = null) {
  try {
    const res = await fetch(`/api/team${query}`, { method: body ? "POST" : "GET", headers: { "x-link": link, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  } catch { return { status: 0, data: { say: "You're offline. Try again when you have a signal." } }; }
}
const isLead = () => Boolean(view?.lead), isCloser = () => Boolean(view?.closer);
function draw(keep = true) {
  const note = keep ? $("[data-note]")?.value ?? "" : "", at = $("[data-list] .tm-list")?.scrollTop ?? 0;
  app.innerHTML = isCloser() ? closerPage(view.closer, { said: ui.said, roomSaid: ui.roomSaid }) : isLead() ? leadPage(view.lead, ui) : repPage(view.rep, { ...ui, words, kept: wordsKept, now: new Date(), note });
  const list = $("[data-list] .tm-list");
  if (list) list.scrollTop = at;
}
function say(s) { ui.said = s; const el = $("[data-said]"); if (el) el.textContent = s; }
function closed(s) { view = null; app.innerHTML = '<section class="ow-app tm-closed"><p class="ow-line" role="status"></p></section>'; $("p", app).textContent = s; }

async function open() {
  link = location.hash.slice(1) || kept.get() || "";
  if (!link) return closed("Open this page from the link you were sent.");
  const { status, data } = await api();
  if (status !== 200) return closed(data.say ?? "This page didn't open. Try again in a minute.");
  kept.set(link);
  if (data.closer) kept.set(link, CLOSER_KEY);
  view = data; ui = fresh(); words = view.rep ? wordsOf(store(), view.rep.id) : {}; wordsKept = true;
  draw(false);
}
addEventListener("hashchange", open);

// ── files and copying ──
function save(name, text) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type: "text/csv" })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const fileName = (who, day) => `${who.replace(/[^\p{L}\p{N}]+/gu, " ").trim()} ${day}.csv`;
async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); say(done); } catch { prompt("Copy this:", text); }
}
async function download(button, reps) {
  button.disabled = true;
  const lists = [];
  for (const r of reps) {
    const { status, data } = await api(`?rep=${encodeURIComponent(r.id)}`);
    if (status !== 200) { button.disabled = false; return say(data.say ?? "The file didn't come through. Try again."); }
    lists.push({ rep: data.list.rep, numbers: data.list.numbers.filter((n) => !n.outcome) });
  }
  save(fileName(reps.length === 1 ? reps[0].name : view.lead.team, view.lead.day), dialerCsv(lists));
  for (const r of reps) await api("", { filed: r.id });
  button.disabled = false;
  say(reps.length === 1 ? `${reps[0].name}'s numbers are in your downloads.` : "Everyone's numbers are in your downloads, in one file.");
}

// ── a rep's calls ──
async function mark(outcome, extra = {}) {
  const now = new Date(), n = view.rep.numbers.find((x) => x.id === (ui.id ?? inOrder(view.rep.numbers, now)[0]?.id));
  if (!n) return;
  const call = { lead: n.id, outcome, note: $("[data-note]")?.value ?? "", ...extra };
  if (outcome === "meet_booked") {   // this one waits: a demo that did not save would leave an owner on a call alone
    const { status, data } = await api("", { call });
    if (status !== 200) return say(data.say ?? "The demo didn't save. Try again.");
  } else unsaved.push(call);
  if (outcome === "dnc") view.rep.numbers = view.rep.numbers.filter((x) => x !== n);
  else Object.assign(n, { outcome, callAt: outcome === "callback" ? extra.callbackAt : null });
  ui = fresh({ said: outcome === "meet_booked" ? `The demo with ${n.business} is saved, with your name on it.` : outcome === "dnc" ? `${n.business} won't be called again.` : "" });
  draw(false);
  if (matchMedia("(max-width: 1000px)").matches) scrollTo({ top: 0 });
  send();
}
let sending = false;
async function send() {
  if (sending) return;
  sending = true;
  while (unsaved.length) {
    const { status, data } = await api("", { call: unsaved[0] });
    if (status === 0 || status >= 500) { say(`${unsaved.length === 1 ? "One call hasn't" : `${unsaved.length} calls haven't`} saved yet. Keep this page open: it tries again by itself.`); setTimeout(send, 15000); break; }
    unsaved.shift();
    if (status !== 200) say(data.say ?? "A call didn't save.");
    else if (/saved yet/.test(ui.said)) say("");
  }
  sending = false;
}
addEventListener("beforeunload", (e) => { if (unsaved.length) e.preventDefault(); });

// ── what is pressed ──
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("button");
  if (!b || !view || isCloser()) return;   // a closer's page is all links
  const has = (k) => b.hasAttribute(`data-${k}`);
  if (isLead()) {
    const rep = view.lead.reps.find((r) => r.id === b.closest("[data-rep]")?.dataset.rep);
    if (has("copy-link")) return copy(rep.link, `${rep.name}'s link is copied. Send it to them once: it works every day.`);
    if (has("copy-note")) return copy(morningNote(view.lead), "Copied. Paste it where your team talks.");
    if (has("file")) return download(b, [rep]);
    if (has("file-all")) return download(b, view.lead.reps);
    if (has("remove")) {
      // pressed twice, so a slip takes nobody off
      if (!b.dataset.sure) { b.dataset.sure = String(Date.now()); b.textContent = "Press again to remove"; return; }
      if (Date.now() - Number(b.dataset.sure) < 600) return;   // a double click is one press
      return change({ remove: rep.id }, `${rep.name} is off the team, and their link is closed.`);
    }
    return;
  }
  if (has("open")) { ui = fresh({ id: b.dataset.open }); draw(false); if (matchMedia("(max-width: 1000px)").matches) scrollTo({ top: 0, behavior: "smooth" }); return; }
  if (has("flow")) return go(FLOW.findIndex((x) => x.key === b.dataset.flow));
  if (has("side")) { ui = { ...ui, side: b.dataset.side || null }; draw(); $("[data-side-at] h3, [data-flow-at] h3")?.focus({ preventScroll: true }); return inView(); }
  if (has("cancel")) { ui.panel = null; return draw(); }
  if (has("mark")) {
    const k = b.dataset.mark;
    if (k === "meet_booked") { go(FLOW.length - 1); const form = $("[data-meet-form]"); $("input", form)?.focus({ preventScroll: true }); form?.scrollIntoView({ block: "center", behavior: "instant" }); return; }
    if (["callback", "dnc"].includes(k) && !has("sure")) { ui = { ...ui, id: ui.id ?? inOrder(view.rep.numbers, new Date())[0]?.id, panel: k }; draw(); $(".tm-ask input")?.focus(); return; }
    return mark(k);
  }
  if (has("file")) {
    save(fileName(view.rep.rep, view.rep.day), dialerCsv([{ rep: view.rep.rep, numbers: openRows(view.rep.numbers, new Date()) }]));
    await api("", { filed: true });
    say("Your numbers are in your downloads.");
  }
});
/** One of the five. On a phone the step is brought to the top of the screen; on a desk only when it is out of sight. */
function go(step) {
  ui = { ...ui, id: ui.id ?? $("[data-number]")?.dataset.number ?? null, step, side: null, panel: null };
  draw();
  $(`[data-flow="${FLOW[step].key}"]`)?.focus({ preventScroll: true });
  inView();
}
const inView = () => { const el = $(".fl"), top = el?.getBoundingClientRect().top ?? 0; if (el && (innerWidth <= 760 || top < 0 || top > innerHeight * 0.6)) el.scrollIntoView({ block: "start", behavior: "instant" }); };
document.addEventListener("input", (e) => {
  const own = e.target.matches?.("[data-own-words]") ? e.target.dataset.ownWords : null;
  if (own) {
    words = { ...words, [own]: e.target.value };
    const kept = keepWords(store(), view.rep.id, own, e.target.value);
    if (kept !== wordsKept) { wordsKept = kept; $("[data-words-kept]").textContent = keptSaid(kept); }
  } else if (e.target.closest?.("[data-meet-form]")) ui.meet = { ...ui.meet, [e.target.name]: e.target.value };
});
async function change(body, done) {
  const { status, data } = await api("", body);
  if (status !== 200) return say(data.say ?? "That didn't save. Try again.");
  if (data.lead) { view = data; ui.said = done; draw(); }
}
document.addEventListener("submit", async (e) => {
  const f = e.target, d = new FormData(f);
  e.preventDefault();
  if (f.matches("[data-room-form]")) {
    const { status, data } = await api("", { room: d.get("room") });
    // said beside the box: on a phone the top of the page is far above it
    if (status !== 200) { $("[data-room-said]").textContent = data.say ?? "That didn't save. Try it again."; return; }
    changes++; view = data; ui.roomSaid = "Saved. Your demos are held in your own room now."; draw(); $("[data-room]").scrollIntoView({ block: "nearest", behavior: "instant" });
  } else if (f.matches("[data-add-form]")) { const b = $("button", f); b.disabled = true; await change({ add: d.get("names") }, "Their lists are ready. Copy the message and send it to your team."); b.disabled = false; }
  else if (f.matches("[data-stop-form]")) {
    const { status, data } = await api("", { stop: d.get("stop") });
    if (status === 200) {
      const gone = String(d.get("stop")).replace(/\D/g, "").slice(-10);
      if (!isLead()) { view.rep.numbers = view.rep.numbers.filter((n) => n.phone !== gone); ui.id = null; }
      ui.said = `${data.stopped} won't be called again by anyone.`; draw();
    } else say(data.say);
  } else if (f.matches("[data-callback-form]")) mark("callback", { callbackAt: new Date(d.get("at")).toISOString() });
  else if (f.matches("[data-meet-form]")) mark("meet_booked", { meet: { at: new Date(d.get("at")).toISOString(), email: d.get("email") } });
});

// a page left open: a new day's list by itself, and the lead's figures as the calls come in; never under someone typing
const typing = () => ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName) || Boolean($("[data-add-form] textarea")?.value) || Boolean(view?.closer && $("#cp-room") && $("#cp-room").value !== (view.closer.room ?? ""));
let changes = 0;   // a refresh asked for before something was saved is not drawn over it
async function again() {
  if (document.visibilityState !== "visible" || !view || typing() || ui.panel || unsaved.length) return;
  const before = changes, { status, data } = await api();
  if (status === 401) return closed(data.say);
  if (status !== 200 || before !== changes || typing() || ui.panel || unsaved.length) return;
  const was = view;
  view = data;
  if (JSON.stringify(was) !== JSON.stringify(data)) { if (view.rep && !ui.id) ui.id = $("[data-number]")?.dataset.number ?? null; draw(); }
}
setInterval(again, 60000);
document.addEventListener("visibilitychange", again);
open();
