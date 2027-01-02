// The owner app in the browser (docs/history/SPEC.md section 10, task 7a): sign in with Hubricon's own sign-in
// (passkeys, assets/sign-in.js, 2026-12-19; the session is a cookie this script never sees), ask /api/owner for Home and draw it with
// lib/owner_page.js, and send a dropped or chosen file to be read at once. Until the owner opens their
// tree it is the setup screen (task 7b): each panel's answer is sent as it is given. The tabs along the top
// bar: Today, Build and Your business, with Settings and signing out behind the person's initial.
// There is no Ask box, and nothing here needs an AI: the lists in Hubris are proposed and kept with a tap (2026-12-13);
// an owner who uses an AI connects it in Settings to ask for more.
import { numberChoice } from "/assets/pick-number.js";
import { alertsPanel, ownerPage, passkeysPanel, peoplePanel, planPanel } from "/lib/owner_page.js";
import { ROLES } from "/lib/access.js";
import { carryWhen, KEPT, keptDo } from "/lib/carry.js";
import { filledIn } from "/lib/blanks.js";
import { beat, breathe } from "/lib/motion.js";
import { eventsBetween, seenOf, stepsOf } from "/lib/tree_events.js";
import { treeCamera } from "/assets/owner-tree.js";
import { mountSheet } from "/assets/owner-sheet.js";
import { chosen, filesIn, mountPile } from "/assets/pile.js";
import { dressToday, mountToday } from "/assets/owner-today.js";
import { mountDesk } from "/assets/today-desk.js";
import { nothingForThem } from "/lib/today_screen.js";
import { mountBoard } from "/assets/board.js";
import { mountWork } from "/assets/owner-work.js";
import { WORDS } from "/lib/sign_in.js";
import { mountSignIn, passkeys, signOut } from "/assets/sign-in.js";
import { hubrisState } from "/lib/hubris_state.js";
import { mountLive } from "/assets/owner-live.js";
import { sentSaid } from "/lib/paper_said.js";
import { mountBuild } from "/assets/build.js";
import { mountOwnKind } from "/assets/own-kind.js";
import { mountOwnSheet } from "/assets/own-sheet.js";
import { mountHalf } from "/assets/owner-half.js";
import { mountGetOut } from "/assets/get-out.js";
import { mountShape } from "/assets/shape.js";
import { mountShelf } from "/assets/shelf.js";
import { mountPages } from "/assets/pages.js";
import { mountSoftware } from "/assets/software.js";
import { mountMade } from "/assets/made.js";
import { forgetGithub } from "/assets/own-github.js";
import { mountLlm } from "/assets/your-llm.js";
import { mountThreePart } from "/assets/three-part.js";
import { mountRules } from "/assets/rules.js";
import { mountIntro } from "/assets/owner-intro.js";
import { mountPaperwork } from "/assets/paperwork.js";
import { heardAgain, isWatched, keepPicture, stagesIn, watching } from "/assets/together.js";
import { tooLong } from "/lib/said_most.js";
import { mountAiHere } from "/assets/ai-here.js";
import { mountMoneyMap } from "/assets/money-map.js";

const $ = (s, el = document) => el.querySelector(s);

// the Supabase session the emailed link used to leave on this device (before 2026-12-19) is no longer read: it is
// cleared, so no old token stays where a script could take it
try { localStorage.removeItem("hubricon_session"); } catch { /* private mode */ }

// ── a setup sitting (lib/sitting.js): the card-saved page leaves the owner one, on the Meet, good for the first hours,
// and this page opens straight into setup with it. It is kept in this browser by /start (assets/start.js), for a card
// page this browser opened itself, and it arrives no other way: nothing in an address is ever taken as one, so a
// link somebody sends cannot seat its reader in their business. It is sent as it was given and never read here;
// the owner's own sign-in replaces it ──
const SIT = "hubricon_sitting";
const sitLoad = () => { try { const t = localStorage.getItem(SIT); return /^[A-Za-z0-9_-]{60,600}$/.test(t ?? "") ? t : null; } catch { return null; } };
// a sitting that ends takes what was carried for it (carryIn, below): the export /start kept is deleted with it
const sitForget = () => { const had = sitLoad(); try { localStorage.removeItem(SIT); } catch { /* private mode */ } if (had) dropCarry(); };
const SIGN_IN_FIRST = "That one needs your sign-in. Sign in with your passkey, or get a code by email. Nothing here has changed.";

// ── signing in (assets/sign-in.js): a passkey, or an emailed code that lets this device make one ──
let signinSay = "";   // what the server said when a sitting ended
let pages = null;   // a page being made, or left open on a screen (assets/pages.js)
let live = null;   // Settings' drop folder and QuickBooks: it forgets everything when anyone signs in or out
const signin = mountSignIn({ onSignedIn: () => { live?.reset(); forgetGithub(); sitForget(); signinSay = ""; open(); } });
function showSignin(said = signinSay) {
  live?.reset(); forgetGithub();
  $("#app").innerHTML = "";
  // in a sitting the tree is one press away: signing in is only for what a sitting can't do
  signin.show(said, { back: Boolean(sitLoad()) });
}

// ── what the owner has seen of Home, kept on this device (task 16b): each change plays once, the first time ──
const SEEN = "hubricon_seen";
const seenKey = (v) => `${SEEN}:${v.business || "tree"}`;
const seenLoad = (v) => { try { return JSON.parse(localStorage.getItem(seenKey(v))); } catch { return null; } };
const seenSave = (v) => { try { localStorage.setItem(seenKey(v), JSON.stringify(seenOf(v))); } catch { /* private mode */ } };

// ── Home ──
let view = null;
// #home, #built, #wiring, or an old #account=<name>, which opens that customer's page on the map (settle, below; an old #yours or #record opens Hubris)
const accountNow = () => { if (!location.hash.startsWith("#account=")) return null; const n = location.hash.slice(9).replace(/\+/g, " "); try { return decodeURIComponent(n); } catch { return n; } };
const WAS = { yours: "built", record: "built", build: "built" };
// #business, or #business?thing=customer&key=..., or #business?q=...: Your business, one screen of the map (lib/owner_business.js)
const businessNow = () => (/^#business(\?|$)/.test(location.hash) ? location.hash.slice(9).replace(/^\?/, "") : null);
/**
 * One page a customer: an old #account= link opens their page on the map, whoever made it. Before the owner's own sign-in
 * (a sitting) the map is not open yet, so there a customer still opens as their branch.
 */
function settle() {
  const name = accountNow(), p = new URLSearchParams(businessNow() ?? ""), to = (hash) => history.replaceState(null, "", hash);
  if (name && !sitLoad()) to(`#business?${new URLSearchParams({ thing: "customer", key: name })}`);
  else if (sitLoad() && p.get("thing") === "customer" && p.get("key") && p.size === 2) to(`#account=${encodeURIComponent(p.get("key"))}`);
}
/** The build on the screen at this address (lib/build_screen.js), or null. */
const buildNow = (at = location.href) => { const q = String(at ?? "").split("#business?")[1]; return q ? new URLSearchParams(q).get("build") : null; };
const roomNow = () => { const r = accountNow() ? "account" : businessNow() != null ? "business" : (location.hash.slice(1) || "home").replace(/[^a-z]/g, ""); return WAS[r] ?? r; };
/** The owner's own day, which can be a day behind or ahead of the server's. */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/** On a slow signal a screen takes a while: after a moment a line runs under the bar and a screen reader is told, until it is here. */
let waits = 0, waitTimer = 0;
async function waiting(asked) {
  if (++waits === 1) waitTimer = setTimeout(() => { document.body.classList.add("is-waiting"); $("[data-waiting]").textContent = "Opening."; }, 250);
  try { return await asked; } finally {
    if (--waits === 0) { clearTimeout(waitTimer); document.body.classList.remove("is-waiting"); $("[data-waiting]").textContent = ""; }
  }
}
/** A screen of the map is drawn on the server from the owner's own files; the view carries it while it is open. */
let askedFor = 0;
async function loadBusiness() {
  const asked = location.hash, nth = ++askedFor;
  const { status, data } = await waiting(businessScreen());
  // the owner has opened something else since, or a file went in and the same screen was asked for again: this answer is an old one
  if (location.hash !== asked || nth !== askedFor) return PASSED;
  if (status === 200 && view) view = { ...view, businessMap: data };
  return status;
}
/** The screen of the map this address is of: its HTML, and which save a board on it was drawn from. */
async function businessScreen() {
  const { status, data } = await api("GET", null, `?business=${encodeURIComponent(businessNow() ?? "")}&today=${today()}`);
  if (status === 401) showSignin();
  return { status, data: status === 200 ? { html: data.html, stamp: data.stamp ?? null, tool: /(^|&)(tool|build|app|piece)=/.test(businessNow() ?? "") } : null };
}
// a screen that couldn't be fetched: the owner stays on the one they have, with what they typed, and is told
const PASSED = -1;   // an answer that came after the owner had moved on
const lost = (status) => status === 0 || status >= 500;
function sayLost() {
  $("[data-lost]")?.remove();
  $(".ow-main")?.insertAdjacentHTML("afterbegin", `<p class="ow-note" role="status" data-lost>That didn't open. Check your connection and try again.</p>`);
}
function sizes() {
  const phone = innerWidth <= 760;
  const width = Math.round(Math.min(1120, innerWidth - (phone ? 24 : 64)));
  return { phone, width, height: Math.round(width * (phone ? 1.9 : 0.69)) };
}
// the introduction (assets/owner-intro.js): three short jobs on their own business, watched for as they are done
const intro = mountIntro({ api: (body) => api("POST", body), view: () => view, room: () => roomNow(), draw: () => draw() });
// Home's camera (assets/owner-tree.js, task 16a), and the account whose page the owner has just left, so
// coming back glides out from its branch to the whole tree
mountToday();
// what the reminders of software their own Claude wrote hold today (lib/built/remind_run.js): asked for once the page is drawn, so it never waits on them
let reminds = null;
const whole = () => (reminds && view ? { ...view, reminders: reminds } : view);
async function askReminders() {
  const { status, data } = await api("POST", { made: { do: "reminders" } });
  if (status !== 200 || !data.reminders) return false;
  const was = JSON.stringify(reminds); reminds = data.reminders;
  return JSON.stringify(reminds) !== was;
}
async function showReminders() { if (await askReminders() && view && ["home", "built"].includes(roomNow()) && !writing()) { if (view.seat?.map || roomNow() === "built") draw(); else desk.again(); } }
const desk = mountDesk({ api, view: () => whole(), reminded: askReminders, took: (next) => { view = { ...next, ...(view?.businessMap ? { businessMap: view.businessMap } : {}) }; }, showSignin: () => showSignin() });
const half = mountHalf();   // an action's form, half filled (assets/owner-half.js)
let camera = null, leftAccount = null;
let drawnAt = innerWidth;   // the width the page was last laid out for
let drawnStage = null;   // the step of onboarding on the page (lib/onboarding.js)
let work = null, software = null, made = null;
// their own LLM: Build it, the panel it connects in, and the moment it is seen (assets/your-llm.js)
const llm = mountLlm({ api, view: () => view, took: (next) => { view = { ...next, ...(view?.businessMap ? { businessMap: view.businessMap } : {}) }; }, showSignin: () => showSignin(), gave: () => made?.wake() });
let buildHere = null, actOpened = "";
/** An address that names an action opens its form, ready to be typed in (lib/build_map.js planNow). */
function openAct() {
  const act = new URLSearchParams(businessNow() ?? "").get("act"), form = act && /^[a-z_]{1,40}$/.test(act) && actOpened !== location.hash ? $(`form[data-act="${act}"]`) : null;
  if (!act) actOpened = "";
  if (!form) return;
  actOpened = location.hash;
  const d = form.closest("details"); if (d) d.open = true;
  const box = form.querySelector("textarea, input:not([type=hidden])"); box?.focus(); box?.scrollIntoView({ block: "center" });
}
/** What is half typed in Hubris, by the screen its box stands on: a new request, one about a thing, or another way of saying one that is kept. */
const halfSaid = new Map(), boxOf = (box) => (box.closest("[data-near-screen]") ? box.form.dataset.instead : box.form.dataset.about ?? "");
function draw({ glide = false } = {}) {
  if (!view) return;
  drawnAt = innerWidth;
  signin.hide();
  const llmWasOpen = llm.shown();
  // a gap half typed is never lost to the page being drawn again (a file read, a list kept, a new width)
  const was = $("[data-gap-words]"), typing = Boolean(was) && document.activeElement === was, caret = was?.selectionStart ?? 0;
  // by the request it is about: the words of one that is kept, shown on its own screen, never stand in the box of the next
  if (was) { if (was.value && was.value !== was.defaultValue) halfSaid.set(boxOf(was), { words: was.value, instead: was.form.dataset.instead }); else halfSaid.delete(boxOf(was)); }
  const held = work?.half();   // who has a row of a list, half filled in
  intro.ready();
  const page = ownerPage(whole(), { room: roomNow(), sitting: Boolean(sitLoad()), introNow: intro.now(), desk: desk.ready(), root: businessNow() === "", ...sizes() });
  if (!made?.around(page)) $("#app").innerHTML = page;   // software somebody is working in stays as it is, with the page drawn afresh around it
  if (llmWasOpen) llm.show();
  dressToday(new URLSearchParams(businessNow() ?? "").get("q") ?? "");
  half.back();
  desk.drawn();
  if ($(".om-graph")) pickBox(picked, { look: false }); else picked = null;
  const drawn = $(".om-canvas"); if (drawn) drawn.style.setProperty("--above", `${Math.max(0, Math.round(drawn.getBoundingClientRect().top + scrollY - 49))}px`);
  if (pairsNow) pairsAsked(pairsNow);
  if (held) work.put(held);
  const box = $("[data-gap-words]");
  const said = box && halfSaid.get(boxOf(box));
  if (said) { box.value = said.words; if (said.instead) box.form.dataset.instead = said.instead; fits(box); }
  if (box && typing) { box.focus({ preventScroll: true }); box.setSelectionRange(caret, caret); }
  // the next step of onboarding, and Today after it, start at their headline, wherever the last one was left
  const stage = view.path?.stage ?? null;
  if (drawnStage && stage !== drawnStage) scrollTo({ top: 0, behavior: "instant" });
  drawnStage = stage;
  // a grid opens on its latest months: the older ones are a scroll to the left
  for (const g of document.querySelectorAll(".ws-scroll:has(> .ws-pivot)")) g.scrollLeft = g.scrollWidth;
  pages?.drawn();
  buildHere?.drawn();
  openAct();
  software?.drawn();
  made?.drawn();
  aiHere?.drawn();
  // the Hubris pulse breathes at rest; the tree on Home gets its camera and its pulse up the trunk
  breathe($(".ow-pulse"));
  const fig = $("[data-tree]");
  camera = fig && view.tree?.accounts?.length
    ? treeCamera(fig, view.tree, { from: leftAccount, onWalk: (name) => { location.hash = `account=${encodeURIComponent(name)}`; } })
    : null;
  if (fig && !camera) breathe(fig);
  leftAccount = null;
  // the changes since the owner last saw Home: remembered at once, so a refresh never plays them again
  if (fig && view.state !== "setup" && view.tree) {
    const events = eventsBetween(seenLoad(view), view);
    seenSave(view);
    camera?.play(stepsOf(events));
  }
  // one beat of movement into the room the owner chose; nothing is hidden before it plays. Coming back to the
  // tree from an account, the camera's glide out is that beat.
  if (glide && !(camera && fig.querySelector("svg[data-level=close]"))) beat($(".ow"), "is-gliding", 320);
  ownKind?.again();
  document.title = "Hubricon.com";
  intro.drawn(); pile.back();
  if (roomNow() === "wiring") { loadPlan(); loadAlerts(); loadPasskeys(); loadPeople(); }
  live?.back();
  if (roomNow() === "wiring" || view.state === "setup") live?.load();
}

/** The host takes a request up to 4.5 MB. A larger one goes squeezed: three years of invoices are about a sixth of their size. */
const SEND_MOST = 4_400_000, SQUEEZE_OVER = 1_000_000;
const TOO_BIG = "That file is larger than I take in one go. Send it as two files, each covering part of the dates.";
/** What to send for a body: { type, body }, or null when it is too large however it goes. */
async function packed(body) {
  const plain = { type: "application/json", body: JSON.stringify(body) };
  if (plain.body.length <= SQUEEZE_OVER) return plain;
  const whole = new Blob([plain.body]);
  if (!globalThis.CompressionStream) return whole.size <= SEND_MOST ? plain : null;
  let small;
  try { small = await new Response(whole.stream().pipeThrough(new CompressionStream("gzip"))).blob(); } catch { return whole.size <= SEND_MOST ? plain : null; }
  return small.size <= SEND_MOST ? { type: "application/gzip", body: await small.arrayBuffer() } : null;
}
async function api(method, body, query = "", { sittingOnly = false, watch = null } = {}) {
  // a sitting first: it is the newest thing this browser was handed, and signing in clears it. Without one, the
  // owner's own session travels as its cookie
  const sit = sitLoad();
  // what was made for one sitting (the export carried from /start) goes as that sitting or not at all
  if (!sit && sittingOnly) return { status: 401, data: {} };
  // a dropped connection answers like any other failure, so every button that asked comes back to life and says so
  let res;
  const sent = body ? await packed(body) : null;
  if (body && !sent) return { status: 413, data: { say: TOO_BIG } };
  try { res = await fetch(`/api/owner${query}`, {
    method, headers: { ...(sit ? { authorization: `Sitting ${sit}` } : {}), ...(sent ? { "content-type": sent.type } : {}), ...(watch ? { "x-watch": "1" } : {}) },
    body: sent?.body,
  }); } catch { return { status: 0, data: {} }; }
  // a file watched on its way through: each stage as the server tells it, then the answer (assets/together.js)
  if (watch && isWatched(res)) { try { return await stagesIn(res, watch); } catch { return { status: 0, data: {} }; } }
  let data = {};
  try { data = await res.json(); } catch { /* a page, not JSON */ }
  if (sit && res.status === 401) {
    // the sitting has ended: forget it, and ask again as whoever is signed in on this device
    sitForget();
    signinSay = data.say ?? "";
    if (!sittingOnly) return api(method, body, query, { watch });
  }
  // what a sitting can't do (a key, alerts, the plan, a download) waits for the owner's own sign-in
  if (sit && res.status === 403 && data.signin) showSignin(data.say ?? SIGN_IN_FIRST);
  return { status: res.status, data };
}

/** The map first, where Today is empty and the address names no screen. What their software reminds of is asked for before, since that alone may be it. */
async function startOnMap(data) {
  view = data.view;
  const plain = () => !location.hash;
  if (!plain()) { if (data.made) void showReminders(); return; }
  if (data.made) await askReminders();
  if (plain() && nothingForThem(whole())) { history.replaceState(history.state, "", "#business"); shownAt = location.href; intro.meet(); }
}

async function open() {
  settle();
  const account = accountNow();
  const { status, data } = await api("GET", null, account ? `?account=${encodeURIComponent(account)}` : "");
  if (status === 401) return showSignin();
  // a link to a customer's page, opened by someone whose role does not open it: their own first screen instead
  if (status === 403 && account && !sitLoad()) { history.replaceState(null, "", location.pathname); return open(); }
  // signed in as someone no business is linked to: end that session, so the next try is clean
  if (status === 403 && !sitLoad()) await signOut();
  if (status !== 200) return showSignin(data.say ?? "Your business didn't open. Try again in a minute.");
  settle();   // the address can have changed while the page was on its way
  markSeen();
  reminds = null;
  // somebody on their people with nothing on Today starts on the map
  if (!sitLoad() && nothingForThem(data.view)) await startOnMap(data);
  else if (data.made) void showReminders();   // they come after the page is drawn
  view = data.view;
  draw();
  carryIn();
  // opened straight on the map: the business screen follows the first draw
  if (businessNow() == null) return;
  const got = await loadBusiness();
  if (got === 200) draw();
  else if (lost(got)) sayLost();
}

// ── a file, chosen or dropped anywhere on the tree ──
const KIND = { invoices: "invoices", bills: "supplier bills", statement: "bank statement", purchase_orders: "purchase orders", stock_count: "stock count", receivables: "unpaid invoices" };
// while a file is read the ring draws round and the state beside it says so (lib/hubris_state.js)
function reading(name) {
  $(".ow-pulse")?.classList.add("is-reading");
  const st = $("[data-state-said]");
  if (st) st.textContent = `Reading ${name}.`;
}
/** The page as it stands has been drawn; a tab nobody is looking at draws nothing, so it never waits long. */
const painted = () => new Promise((done) => { requestAnimationFrame(() => setTimeout(done)); setTimeout(done, 150); });
async function send(file) {
  const line = $("[data-live]");
  if (line) line.textContent = `Reading ${file.name}.`;
  reading(file.name);
  // during setup the count under the steps is where it is said
  const count = $("[data-count]");
  if (count) count.textContent = "Reading your file";
  // that line is on the screen before a large file keeps the page busy
  await painted();
  // a workbook, JSON or XML becomes plain rows here, in this browser (lib/formats.js, loaded with the first file)
  let got = null;
  try { got = await (await import("/lib/formats.js")).readFile(await file.arrayBuffer()); } catch { /* it could not be opened */ }
  if (!got || got.ask) return unread(got?.ask ?? "I couldn't open that file. Try it again.");
  return read(file.name, got.text, { notes: got.notes });
}
/** Where what came of a file is said: the line of the screen they are on. */
const saidAt = () => $("[data-said]") ?? $("[data-yours-said]") ?? $("[data-business-said]");
/** A file that was not read: the ring rests, the line says what it said before, and the reason is on the page. */
function unread(say) {
  $(".ow-pulse")?.classList.remove("is-reading");
  const st = $("[data-state-said]"), line = $("[data-live]"), count = $("[data-count]"), said = saidAt();
  if (st) st.textContent = hubrisState(view).words;
  if (line) line.textContent = view.line;
  if (count) count.textContent = "";
  if (said) { said.textContent = say; said.classList.add("is-unread"); said.scrollIntoView({ block: "nearest" }); }   // on a phone it sits under the fold
}
/**
 * Everything sent at once (assets/pile.js): on the map in one go. A question Hubris asks of one file by its own form (which column is which) comes up after,
 * one at a time, and holds nothing else back.
 */
const pile = mountPile({ api, saidAt, signin: () => showSignin(), landed: async (data) => {
  view = data.view;
  if (view.state !== "setup" && businessNow() !== "") { history.pushState(null, "", "#business"); shownAt = location.href; }
  if (businessNow() != null) await loadBusiness();
  draw(); scrollTo({ top: 0, behavior: "instant" });
  if (data.said && saidAt()) saidAt().textContent = data.said;
  await askAfter(data.waits);
} });
function askAfter(waits = []) { tellings = []; stillNeeds = null; asks = []; firstPass = false; rest = waits.map((w) => ({ name: w.name, text: w.text, notes: [], again: true })); return sendNext(); }
/** One file by itself is read as it always was. Several, a workbook of several filled tabs, or one Hubris has no reader for go in as a pile. */
async function takeAll(list) {
  if (!list.length) return;
  if (list.length > FEW || (list.length > 1 && (view?.state === "setup" || sitLoad()))) return pile.send(list);
  if (list.length > 1) return week(list);
  const [{ file, name }] = list;
  if (isPaper(file)) return take([file]);
  reading(name); await painted();
  const got = await pile.sheets(file); $(".ow-pulse")?.classList.remove("is-reading");
  if (got.filled > 1) return pile.send(list, { opened: { name, got } });
  turned = false; await take([file]);
  if (!turned) return;
  // what its own reader said of it stands where there is nothing of theirs on it either
  const first = saidAt()?.textContent ?? ""; turned = false; saidAt()?.classList.remove("is-unread");
  const got_ = await pile.send(list, { opened: { name, got } }); if (got_?.nothing && first) { saidAt().textContent = first; saidAt().classList.add("is-unread"); }
}
/** This week's two or three files, once the business is up: each read as it is alone, so Today says what it changed, and lists of their own beside them go in together after. */
const FEW = 3;
async function week(list) {
  const opened = new Map();
  for (const x of list) if (!isPaper(x.file)) opened.set(x, await pile.sheets(x.file));
  if ([...opened.values()].some((got) => got.filled > 1)) return pile.send(list);
  theirs = []; await take(list.map((x) => x.file));
  const own = list.filter((x) => theirs.includes(x.file.name)); theirs = null; if (own.length) await pile.send(own);
}
let theirs = null;   // of those, the ones that are lists of their own
let turned = false;   // the last file sent alone had no reader of its own
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-pile-ask], [data-pile-out]"); if (!b || ("pileOut" in b.dataset && !confirm(b.dataset.ask))) return;
  const all = [...b.closest("[data-pile]").querySelectorAll("button")], say = $("[data-pile-said]"), out = "pileOut" in b.dataset; for (const x of all) x.disabled = true; if (say) say.textContent = "One moment.";
  const { status, data } = await api("POST", { drop: out ? { do: "out" } : { do: "answer", id: b.dataset.pileAsk, value: b.value } });
  if (status === 401) return showSignin();
  if (status !== 200) { for (const x of all) x.disabled = false; if (say) say.textContent = data.say ?? "That didn't go through. Try it again."; return; }
  view = data.view; if (businessNow() != null) await loadBusiness(); draw();
  const told = $("[data-pile-said]") ?? saidAt(); if (told) told.textContent = data.said ?? "";
  undoFiles(data, told);
  $("[data-pile-ask]")?.focus({ preventScroll: true });
  await askAfter(data.waits);
});
/** Beside what is said of files just taken out: the press that puts them back. Later on it stands with who took them out (lib/pile_page.js outPanel). */
function undoFiles(data, said) {
  if (!data?.back?.drop || !said) return;
  const b = Object.assign(document.createElement("button"), { type: "button", className: "yr-gap-x", textContent: "Undo" });
  b.dataset.filesBack = data.back.drop; said.append(" ", b);
}
document.addEventListener("click", async (e) => {
  // a list of their own that came off the map, put back from the row of the software that reads it (lib/built_table.js)
  const b = e.target.closest?.("[data-files-back], [data-list-back], [data-piece-back]"); if (!b) return;
  const all = [...document.querySelectorAll("[data-files-back], [data-list-back], [data-piece-back]")], kind = b.dataset.listBack; for (const x of all) x.disabled = true;
  const { status, data } = await api("POST", kind ? { define: { do: "back", id: kind } } : b.dataset.pieceBack ? { made: { do: "back", piece: b.dataset.pieceBack } } : { drop: { do: "back", at: b.dataset.filesBack } });
  if (status === 401) return showSignin();
  if (status === 200) { const now = data.view ?? (await api("GET").catch(() => null))?.data?.view; if (now) view = now; if (businessNow() != null) await loadBusiness(); draw(); } else for (const x of all) x.disabled = false;
  const told = (status === 200 ? null : b.closest("section")?.querySelector("[data-files-said]")) ?? $("[data-yours-said]") ?? $("[data-pile-said]") ?? $("[data-files-said]") ?? saidAt(); if (told) told.textContent = status === 200 ? data.said : data.say ?? "That didn't go through. Try it again.";
});
// whether a number on a list of theirs is a count or dollars (lib/counts_said.js)
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-count-said]"); if (!b) return;
  const card = b.closest("[data-counts]"), all = card.querySelectorAll("button"); for (const x of all) x.disabled = true;
  const { status, data } = await api("POST", { define: { do: "count", id: b.dataset.kind, p: b.dataset.countSaid, money: b.hasAttribute("data-money") } });
  if (status === 401) return showSignin();
  if (status === 200) { redrawn(data.html); const at = saidAt(); if (at) at.textContent = data.said; return; }
  for (const x of all) x.disabled = false; card.querySelector("[data-count-told]").textContent = data.say ?? "That didn't go through. Try it again.";
});
// a row of a list opens from anywhere on it, as its name does
document.addEventListener("click", (e) => {
  const tr = e.target.closest?.(".om-rows tbody tr"); if (!tr || e.target.closest("a, button, input, select, textarea, label, summary, form") || String(window.getSelection())) return;
  tr.querySelector("th a[href]")?.click();
});
/** What was chosen or dropped: papers (a PDF, a photo, a saved email) are read as papers, anything else as an export. */
async function take(files) {
  const papers = files.filter(isPaper);
  await sendAll(files.filter((f) => !isPaper(f)));
  if (!papers.length) return;
  // setup waits for the sales export, and a sitting is for setup: papers open with the owner's business
  if (sitLoad() || view?.state === "setup") { const said = saidAt(); if (said) said.textContent = "That is a paper or a photo, and Hubris starts from the rows behind it. Export the report from your software to Excel or CSV and send that here."; return; }
  return sendPapers(papers);
}
/** Files chosen together (last year and this year) are read one after another, and what came of each is said by its name.
 *  One that has a question for the owner is set aside until every other is in, then asked about. */
let rest = [], tellings = [], stillNeeds = null, asks = [], firstPass = false;
async function sendAll(files) { rest = [...files]; tellings = []; stillNeeds = null; asks = []; firstPass = rest.length > 1; return sendNext(); }
async function sendNext() {
  while (rest.length) {
    const file = rest.shift(), many = rest.length || tellings.length || asks.length, was = asks.length;
    // one asked about before is read again as things stand now: an answer given since may have settled it
    await (file.text && file.again ? read(file.name, file.text, { notes: file.notes }) : send(file));
    if ($(".ow-pick")) { asksLeft(); return; }
    if (many && asks.length === was && !theirs?.includes(file.name)) tellIt(file.name);
    // every file is read first, and only then is anything asked, so leaving at a question loses none of the others
    if (!rest.length && asks.length) { firstPass = false; rest = asks; asks = []; }
  }
}
/** How many more wait behind this question, and which. */
function asksLeft() {
  const form = $(".ow-pick");
  if (!form || !rest.length) return;
  const p = document.createElement("p");
  p.className = "ow-note"; p.dataset.asksLeft = "";
  p.textContent = `${rest.length.toLocaleString("en-US")} more ${rest.length === 1 ? "file waits" : "files wait"} after this one: ${rest.map((f) => f.name).join(", ")}.`;
  form.append(p);
}
function tellIt(name) {
  const said = saidAt();
  if (!said) return;
  tellings.push(/^(:|'s| )/.test(said.textContent.startsWith(name) ? said.textContent.slice(name.length) : "") ? said.textContent : `${name}: ${said.textContent}`);
  said.innerHTML = tellings.concat(!rest.length && stillNeeds ? stillNeeds : []).map((t) => `<span class="ow-told">${escHtml(t)}</span>`).join("");
}
/** One file's text to Hubris, and what it read said back. True once the server has answered it, whatever it said. */
async function read(name, text, { sittingOnly = false, picks = null, notes = [] } = {}) {
  $(".ow-pick")?.remove();
  $("[data-bills-read]")?.remove();
  saidAt()?.classList.remove("is-unread");
  const line = $("[data-live]");
  const count = $("[data-count]");
  if (line) line.textContent = `Reading ${name}.`;
  reading(name);
  // under the steps, the lines of the file as Hubris takes them in
  const lines = Math.max(0, text.split(/\r?\n/).filter((l) => l.trim()).length - 1);
  if (count) count.textContent = `Reading ${lines.toLocaleString("en-US")} lines`;
  await painted();
  const seen = watching(name), sent = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  let status = 0, data = {};
  try { ({ status, data } = await api("POST", { file: { name, text, sent, ...(picks ? { picks } : {}) } }, "", { sittingOnly, watch: seen.on })); } catch { /* the request never arrived */ }
  // the answer never came: the file may well have arrived, so the server is asked before anything is said of it
  if (!status || (status >= 502 && !data.say)) ({ status, data } = await heardAgain(() => api("GET", null, `?sent=${sent}`, { sittingOnly }), {
    reached: seen.reached(), tell: (t) => { for (const at of [line, count, $("[data-said]")]) if (at) at.textContent = t; } }));
  if (status === 401) { showSignin(); return true; }
  if (status !== 200) {
    seen.stop();
    // one that was not added: the page says so from now on, until a file covers its days
    if (data.away) { const at = await api("GET").catch(() => null); if (at?.status === 200 && at.data.view) { view = at.data.view; draw(); } }
    turned = status === 422 && !data.pick && !data.away;
    if (theirs && data.theirs) { theirs.push(name); return false; }
    unread(data.say ?? "That didn't go through. Try it again.");
    // a file that only needs to be told which column is which: the owner says, once, and every file after reads by it
    if (data.pick && !sittingOnly && firstPass) asks.push({ name, text, notes, again: true });
    else if (data.pick && !sittingOnly) askColumns(name, text, data.pick, notes);
    return status >= 400 && status < 500;
  }
  view = data.view;
  // a screen of the map is asked for again, so what waited on this file fills in where they are
  if (businessNow() != null) await loadBusiness();
  draw();
  // in setup the map itself is what comes next, so nothing stands over it
  if (view.state === "setup") seen.stop(); else seen.stand(data.moved, { open: !sitLoad() });   // a setup sitting looks at nothing of the map (lib/sitting.js), so it is offered no way there
  const told = saidAt();
  // over the map of setup the count is under their name already: only what they should know about the file is said again
  const counted = view.path?.stage === "map" && data.read.kind === "invoices" && !tellings.length && !rest.length ? "" : `I read ${data.read.lines.toLocaleString("en-US")} ${data.read.lines === 1 ? "line" : "lines"} of your ${KIND[data.read.kind] ?? "file"}. `;
  if (told) told.textContent = `${counted}${[...notes, ...(data.read.notes ?? [])].join(" ")}`.trim();
  pairsAsked(data.read.pairs?.html);
  stillNeeds = view.path?.stage === "file" ? data.read.needs ?? null : null;
  if (told && stillNeeds && !rest.length && !tellings.length) told.textContent += ` ${stillNeeds}`;
  const c = $("[data-count]");
  if (c) c.textContent = `${data.read.lines.toLocaleString("en-US")} ${data.read.lines === 1 ? "line" : "lines"} read`;
  return true;
}

/** Supplier bills that may be ones they had already, under what the file said: one press each (lib/one_bill.js). */
let pairsNow = "";   // until they leave the page it was dropped on: every drawing of it puts the question back
function pairsAsked(html) {
  pairsNow = html ?? "";
  $("[data-bills-read]")?.remove();
  const over = $("[data-passing]");   // above the file's own picture, which is longer than the screen
  if (html) (over ?? saidAt())?.insertAdjacentHTML(over ? "beforebegin" : "afterend", `<div class="os-read" data-bills-read>${html}</div>`);
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-bill]");
  if (!b) return;
  const read = Boolean(b.closest("[data-bills-read]")), at = () => $(read ? "[data-bills-read] [data-bill-said]" : "[data-bill-said]"), all = [...b.closest("[data-bills]").querySelectorAll("[data-bill]")];
  for (const x of all) x.disabled = true;
  const { status, data } = await api("POST", { one_bill: { id: b.dataset.bill, is: b.dataset.billIs, today: today() } });
  if (status === 401) return showSignin();
  if (status === 200) { view = data.view; if (businessNow() != null) await loadBusiness(); draw(); if (read) pairsAsked(data.html); $("[data-bills] [data-bill]")?.focus({ preventScroll: true }); }
  else for (const x of all) x.disabled = false;
  const said = at();
  if (said) { said.hidden = false; said.textContent = status === 200 ? data.said : (data.say ?? "That didn't go through. Try it again."); }
});

const COLUMN = { who: "is the customer", when: "is the invoice date", what: "is the product", cents: "is the amount of the line", qty: "says how many were sold", unitCents: "is the price of one", invoice: "is the invoice number", bill: "is the bill number", po: "is the order number" };
const escHtml = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/** Files that wait on an answer (lib/waiting.js), left out: none of them was kept, so only the word that they wait goes. */
async function leaveOut(out) { const { status, data } = await api("POST", { wait: { out } }); if (status === 401) showSignin(); else if (status === 200) view = data.view; return status === 200; }
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-wait-out]");
  if (!b) return;
  b.disabled = true;
  if (await leaveOut(b.dataset.waitOut.split(" "))) draw(); else b.disabled = false;
});
/**
 * Which column is which, one question a column, with Hubris's own reading already chosen and three of that column's
 * values under it, so the owner checks by looking at their own words and changes what is wrong. The two it can do
 * without (how many, and the price of one) are asked only when it found them.
 */
function askColumns(name, text, pick, notes = []) {
  const at = saidAt();
  if (!at || !(pick?.missing?.length || pick?.dates || pick?.older || pick?.numbers || pick?.fixes || pick?.back || pick?.whole || pick?.set)) return;
  const seen = (h) => (h && pick.examples?.[h]?.length ? `For example: ${pick.examples[h].join(" · ")}` : "");
  const row = (k, chosen, none) => `<label class="ob-in"><span class="ob-in-l">Which column ${escHtml(COLUMN[k] ?? `is ${k}`)}?</span><select name="${escHtml(k)}"${none ? "" : " required"}><option value="">${none ?? "Choose a column"}</option>${
    [...new Set(pick.headings)].map((h) => `<option value="${escHtml(h)}"${h === chosen ? " selected" : ""}>${escHtml(h)}</option>`).join("")}</select><span class="ow-help" data-seen>${escHtml(seen(chosen))}</span></label>`;
  const form = document.createElement("form");
  form.className = "ow-pick";
  const dates = pick.dates ? `<label class="ob-in"><span class="ob-in-l">Which day is ${escHtml(pick.dates.said)}?</span><select name="dates" required><option value="">Choose a day</option><option value="month">${escHtml(pick.dates.month)}</option><option value="day">${escHtml(pick.dates.day)}</option></select></label>` : "";
  // a line with no number that may correct one they sent before (lib/file_history.js)
  const many = (pick.fixes ?? []).length > 1 ? `<p class="ow-row" data-fix-all><button type="button" class="ow-save" value="yes">All ${pick.fixes.length.toLocaleString("en-US")} replace the old ones</button> <button type="button" class="ow-save" value="no">All ${pick.fixes.length.toLocaleString("en-US")} are second ones, count both</button></p>` : "";
  const fixes = many + (pick.fixes ?? []).map((f) => `<label class="ob-in"><span class="ob-in-l">${escHtml(f.said)}</span><select name="fix_${escHtml(f.line)}" required><option value="">Choose one</option>${f.of ? f.of.map((o) => `<option value="${escHtml(o.value)}">It replaces ${escHtml(o.said)}</option>`).join("") : '<option value="yes">The new one replaces the old one</option>'}<option value="no">${f.of ? "It is another one, count them all" : "They are two, count both"}</option><option value="old">${f.of ? `It is ${escHtml(f.of[0].said)}, and that figure is right` : "They are one, and the one I had is right"}</option></select></label>`).join("");
  // a file with no bill numbers: whether it holds every bill of its days (lib/file_picture.js)
  const whole = pick.whole ? `<label class="ob-in"><span class="ob-in-l">${escHtml(pick.whole.say.split("? ")[0])}?</span><select name="whole" required><option value="">Choose one</option><option value="yes">Yes, it takes the place of what I sent for those days</option><option value="no">No, it holds only some of them</option></select><span class="ow-help">${escHtml(pick.whole.help)}</span></label>` : "";
  // a file that would change back what they have: each line answered by itself, and one press for all of them
  const back = pick.back ? `<div class="ob-in" data-back><span class="ob-in-l">${escHtml(pick.back.say)}</span>${pick.back.lines.length > 1 ? '<p class="ow-row"><button type="button" class="ow-save" value="yes">Use this file for all of them</button> <button type="button" class="ow-save" value="no">Keep what I have for all of them</button></p>' : ""}${pick.back.lines.map((x, i) => `<label class="ob-in"><span class="ow-help">${escHtml(x)}</span><select name="back_${escHtml(pick.back.keys[i])}" required><option value="">Choose one</option><option value="yes">This file is right</option><option value="no">What I have is right</option>${pick.back.two[i] ? '<option value="both">Both are real, count both</option>' : ""}</select></label>`).join("")}</div>` : "";
  // left unanswered, nothing is decided for them, and the box says so
  const unsaid = fixes || back || whole ? `<p class="ow-note" data-unsaid>If you leave this unanswered, nothing in the file counts and what you had stays as it was. The file waits, and Today says so.</p>` : "";
  // sales with no invoice numbers, all at once in place of what they have, or not at all (lib/whole_set.js)
  const set = pick.set ? `<div class="ob-in" data-set><input type="hidden" name="set" value="${escHtml(pick.set.yes)}">${pick.set.lines.map((x) => `<p class="ow-note">${escHtml(x)}</p>`).join("")}</div>` : "";
  form.innerHTML = set + dates + whole + fixes + back + unsaid + pick.missing.map((k) => row(k, pick.suggest?.[k])).join("") + (pick.numbers ? numberChoice(pick) : Object.entries(pick.also ?? {}).map(([k, h]) => row(k, h, "Leave it out")).join(""))
    // an older stock count: the newer one is in use unless they say this one is right
    + (set ? '<button type="submit" class="ws-btn ws-btn-1">Use this file</button> <button type="button" class="ws-btn" data-pick-drop>Keep what I have</button>'
      : pick.older ? '<input type="hidden" name="older" value="yes"><button type="submit" class="ws-btn">Use the older one</button> <button type="button" class="ws-btn ws-btn-1" data-pick-drop>Keep the newer one</button>'
      : `<div class="ow-pick-end"${(pick.fixes ?? []).length > 3 ? " data-stays" : ""}>${(pick.fixes ?? []).length > 1 ? '<p class="ow-note" role="status" data-left></p>' : ""}<button type="submit" class="ws-btn ws-btn-1">Read it</button> <button type="button" class="ow-later" data-pick-drop>It's the wrong file</button>${pick.missing.length ? ' <button type="button" class="ow-later" data-pick-own>It\'s a list of our own</button>' : ""}</div>`);
  // how many lines still need an answer, beside the way on, in sight however long the list is
  const left = () => { const at = form.querySelector("[data-left]"), all = [...form.querySelectorAll('select[name^="fix_"]')], open = all.filter((s) => !s.value).length; if (at) at.textContent = open ? `${open.toLocaleString("en-US")} of ${all.length.toLocaleString("en-US")} still ${open === 1 ? "needs" : "need"} an answer.` : `All ${all.length.toLocaleString("en-US")} are answered.`; };
  left();
  at.after(form);
  $("[data-pick-drop]", form).addEventListener("click", () => { const more = rest.length || tellings.length; form.remove(); at.textContent = `Left out: ${name}. Nothing of it was kept.`; if (pick.waits) leaveOut([pick.waits]); if (more) tellIt(name); sendNext(); });
  // no export at all, but a list they keep: it goes on the map as that
  form.querySelector("[data-pick-own]")?.addEventListener("click", async () => { form.remove(); at.textContent = ""; at.classList.remove("is-unread"); if (pick.waits) await leaveOut([pick.waits]); await pile.send([{ file: null, name }], { opened: { name, got: pile.asText(text) } }); });
  // one press for all the same: each stays there to be changed by itself
  form.querySelector("[data-fix-all]")?.addEventListener("click", (e) => { if (e.target.value) for (const s of form.querySelectorAll('select[name^="fix_"]')) s.value = e.target.value; left(); });
  form.querySelector("[data-back]")?.addEventListener("click", (e) => { if (e.target.value && e.target.matches("button")) for (const s of form.querySelectorAll('select[name^="back_"]')) s.value = e.target.value; });
  form.addEventListener("change", (e) => {
    left(); const s = e.target.closest("label")?.querySelector("[data-seen]"); if (s) s.textContent = seen(e.target.value); });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const more = rest.length || tellings.length;
    await read(name, text, { notes, picks: { ...pick.picks, ...Object.fromEntries([...new FormData(form)].filter(([, h]) => h)) } });
    if ($(".ow-pick")) return;
    if (more) tellIt(name);
    sendNext();
  });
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

// ── setup's answers: the bank panel, a panel left for later, and "Open Today" ──
async function answer(body, button = null) {
  // what came of it is said beside the button that was pressed, and the button waits while it is on its way
  const said = button?.closest(".op-stage")?.querySelector("[data-join-said], [data-yours-said]") ?? $("[data-said]");
  if (button) button.disabled = true;
  if (button && said) said.textContent = "One moment.";
  if (accountNow()) body = { ...body, account: accountNow() };
  const { status, data } = await api("POST", body);
  if (status === 401) return showSignin();
  if (status !== 200) { if (button) button.disabled = false; if (said) said.textContent = data.say ?? "That didn't go through. Try it again."; return; }
  view = data.view;
  draw();
}
document.addEventListener("submit", (e) => {
  const f = e.target;
  if (f.matches("[data-bank]")) {
    e.preventDefault();
    answer({ bank: { tools: f.tools.value } });
  }
});
document.addEventListener("click", (e) => {
  const skip = e.target.closest?.("[data-skip]");
  if (skip) return answer({ skip: skip.dataset.skip });
  const go = e.target.closest?.("[data-open]:not([disabled])");
  if (go) return answer({ open: true }, go);
  // onboarding (lib/onboarding.js): in a sitting, the way to the owner's own sign-in
  if (e.target.closest?.("[data-path-signin]")) showSignin("Sign in, and you're back on this step.");
});
const goesIn = (input) => { const list = chosen(input.files); input.value = ""; takeAll(list); };
document.addEventListener("change", (e) => { if (e.target.matches("[data-upload]") && e.target.files[0]) goesIn(e.target); });
// the page can be drawn again while the owner is still choosing: the button they pressed is off the page by then, and what they chose still goes in
document.addEventListener("click", (e) => { const b = e.target; if (b.matches?.("input[data-upload]")) b.onchange = () => { if (!b.isConnected && b.files[0]) goesIn(b); }; });
document.addEventListener("dragover", (e) => { const z = e.target.closest?.("[data-drop]"); if (z) { e.preventDefault(); z.classList.add("is-over"); } });
document.addEventListener("dragleave", (e) => { const z = e.target.closest?.("[data-drop]"); if (z && !z.contains(e.relatedTarget)) z.classList.remove("is-over"); });
document.addEventListener("drop", (e) => {
  const z = e.target.closest?.("[data-drop]");
  if (!z) return;
  e.preventDefault();
  z.classList.remove("is-over");
  filesIn(e.dataTransfer).then(takeAll);
});

// ── moving between rooms, and Today's moves (task 7c) ──
let wasAccount = accountNow();
// Today as it stands: asked again when work changed on a list's own screen, and when somebody comes back to a page left
// open, since what they were given meanwhile is on it
let todayMoved = false, todayAt = Date.now();
const TODAY_REST = 60000;
async function freshToday() {
  const { status, data } = await api("GET", null);
  if (status !== 200 || !data.view) return false;
  if (data.made) await askReminders();
  todayMoved = false; todayAt = Date.now();
  view = { ...data.view, ...(view?.businessMap ? { businessMap: view.businessMap } : {}) };
  return true;
}
// their own AI, at work while they watch (assets/ai-here.js): what it puts in front of them is on Today as it lands
const aiHere = mountAiHere({ api, view: () => view, arrived: async () => { if (roomNow() === "home" && !writing() && await freshToday() && roomNow() === "home" && !writing()) draw(); } });
/**
 * Somebody comes to Today or Hubris, from another screen or from another window: one small question says whether anything was saved since these were drawn, by
 * anybody, and only then are they asked for again and drawn where they stand. Nothing asks while nobody moves.
 */
let looks = 0, coming = 0;
async function lookAgain({ back = false } = {}) {
  const at = location.hash, nth = ++looks, here = () => nth === looks && location.hash === at && Boolean(view) && view.state !== "setup" && ["home", "built"].includes(roomNow()) && !writing();
  if (document.hidden || sitLoad() || !here()) return;
  // left open a while, what waits for them there may have changed with no save of the files: all of it is asked for again
  if (!back || Date.now() - todayAt < TODAY_REST) { if (!view.stamp) return; const { status, data } = await api("GET", null, "?stamp=1"); if (status !== 200 || data.stamp == null || data.stamp === view?.stamp || !here()) return; }
  if (!await freshToday() || !here()) return;
  const y = scrollY, folds = gapsAsLeft(); keepPicture(draw); folds(); scrollTo({ top: y, behavior: "instant" });
}
// two windows side by side are both in sight, so coming back to this one is only said by its focus; where both are said, it is one look
const cameBack = () => { clearTimeout(coming); coming = setTimeout(() => void lookAgain({ back: true }), 50); };
document.addEventListener("visibilitychange", cameBack);
addEventListener("focus", cameBack);
/**
 * What their LLM wrote, or what is on, is another than this page was drawn from: whichever screen it is, setup's too, is asked for again and drawn where it
 * stands. Never while somebody is typing on it: the next look asks again (assets/made.js). -> whether it was drawn
 */
async function madeMoved() {
  todayMoved = true;
  const at = location.hash, still = () => location.hash === at && !typed($("[data-gap-words]")) && (typed() || !writing());
  if (!still() || !await freshToday() || !still()) return false;
  if (businessNow() != null && await loadBusiness() !== 200) return false;
  if (!still()) return false;
  const y = scrollY, back = gapsAsLeft(); keepPicture(draw); back(); scrollTo({ top: y, behavior: "instant" });
  return true;
}
/** What is missing scrolls in its own card, with the rest folded: drawn again by itself, it stands open and scrolled as it was. -> puts it back */
function gapsAsLeft() {
  const card = () => $("[data-missing]"), folds = (el) => [...(el?.querySelectorAll("details") ?? [])].map((d) => ({ d, key: `${d.closest("[data-gap-row]")?.dataset.gapRow ?? ""}/${d.className}` }));
  const head = card()?.getBoundingClientRect().top ?? 0, first = card()?.scrollTop ? [...card().querySelectorAll("[data-gap-row]")].find((r) => r.getClientRects().length && r.getBoundingClientRect().bottom > head + 60) : null;
  const id = first?.dataset.gapRow, off = first ? first.getBoundingClientRect().top - head : 0, open = new Set(folds(card()).filter((x) => x.d.open).map((x) => x.key));
  const back = () => {
    for (const { d, key } of folds(card())) if (open.has(key)) d.open = true;
    const row = id && card()?.querySelector(`[data-gap-row="${CSS.escape(id)}"]`); if (row) card().scrollTop += row.getBoundingClientRect().top - card().getBoundingClientRect().top - off;
  };
  // the hand-overs that stood open are put back a frame later (assets/your-llm.js), and make the rows above taller again
  return () => { back(); requestAnimationFrame(() => requestAnimationFrame(back)); };
}
let shownAt = location.href;   // the address of the screen drawn now
// where each screen was left, so going back to a long list lands on the row it was left at (the newest 40 screens). A
// screen already seen carries a mark in the browser's history, which is how going back is told from opening it anew
const leftAt = new Map();
/** At a desk a long table scrolls in its own box, so its place is kept beside the page's. */
const longBoxes = () => [...document.querySelectorAll(".ow-main .ws-scroll")];
let goingBack = false, cameFrom = null;   // cameFrom: the screen the one on show was opened from, while it is the very next one back
let moves = 0, drawnMove = 0;   // a tap whose screen never came leaves its own step in the browser's history
/** A screen that could not be fetched: the owner stays, and nothing is known of what is one step back. */
function stayed() { history.replaceState(null, "", shownAt); cameFrom = null; ownKind?.again(); sayLost(); }
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
/** Two addresses of one screen, however each spells its spaces and in whatever order. */
const sameScreen = (a, b) => { const said = (u) => { const [room, q = ""] = new URL(u).hash.split("?"), p = new URLSearchParams(q); p.sort(); return `${room}?${p}`; }; return said(a) === said(b); };
const markSeen = () => history.replaceState({ seen: true }, "", location.href);
addEventListener("popstate", (e) => { goingBack = Boolean(e.state?.seen); });
addEventListener("scroll", () => {
  if (!view || location.href !== shownAt) return;
  leftAt.delete(shownAt); leftAt.set(shownAt, { y: scrollY, boxes: longBoxes().map((b) => b.scrollTop) });
  if (leftAt.size > 40) leftAt.delete(leftAt.keys().next().value);
}, { capture: true, passive: true });
document.addEventListener("click", (e) => {
  // "Back to the list", pressed on a screen opened from that list, is the browser's own Back: the same place in it
  const back = e.target.closest?.("a.ws-back, a[data-back]");
  if (back && cameFrom && sameScreen(back.href, cameFrom) && !e.metaKey && !e.ctrlKey) { e.preventDefault(); history.back(); }
});
/** More stands only where a second row is folded (lib/acts_row.js): each row is measured whole, and one that all fits is marked. */
function foldActs() {
  for (const box of document.querySelectorAll(":is(.ws-tool-acts, .om-obj-acts):has(> .act-more)")) {
    box.classList.add("is-one");
    const tops = [...box.querySelectorAll("a, button, summary")].filter((x) => x.getClientRects().length && !x.closest("form")).map((x) => x.getBoundingClientRect().top);
    if (Math.max(...tops) - Math.min(...tops) <= 20) continue;
    box.classList.remove("is-one");
    // room is kept for More at the end of the row, so where the row now ends is read again
    const at = [...box.querySelectorAll("a, button, summary")].filter((x) => x.getClientRects().length && !x.closest("form")).map((x) => x.getBoundingClientRect()), top = Math.min(...at.map((x) => x.top));
    box.style.setProperty("--more", `${Math.round(Math.max(...at.filter((x) => x.top - top < 20).map((x) => x.right)) - box.getBoundingClientRect().left + 8)}px`);
  }
}
new MutationObserver(foldActs).observe($("#app"), { childList: true, subtree: true });
addEventListener("resize", foldActs);
// the letters change width when the page's own font arrives, and the place of More with them
document.fonts?.addEventListener("loadingdone", foldActs);

addEventListener("hashchange", async () => {
  pairsNow = "";
  if (!view) return;
  settle();
  const back = goingBack, move = ++moves, wasBuild = buildNow(shownAt), wasY = scrollY;
  goingBack = false;
  // an account's page needs that account's orders, so it is fetched; the other rooms are already here
  if (accountNow() && view.account?.name !== accountNow()) {
    const asked = location.hash;
    const { status, data } = await waiting(api("GET", null, `?account=${encodeURIComponent(accountNow())}`));
    if (location.hash !== asked) return;
    if (status === 401) return showSignin();
    if (lost(status)) return stayed();
    if (status === 200) view = data.view;
  }
  if (businessNow() != null) {
    // what takes this screen out (assets/get-out.js) waits: until the next one is drawn it would take the one just left
    const outs = [...document.querySelectorAll(".ob-docs, .dc-side")];
    for (const el of outs) el.inert = true;
    const status = await loadBusiness();
    // two moves close together both ask for the last address: drawn twice, the form the first one opened would shut
    if (status === 401 || status === PASSED || move !== moves) return;
    if (lost(status)) { for (const el of outs) el.inert = false; return stayed(); }
  }
  if (todayMoved && (view.state === "setup" || ["home", "built"].includes(roomNow()))) await freshToday();
  // back on Home from an account's page: the camera starts on that branch and glides out
  if (wasAccount && roomNow() === "home") leftAccount = wasAccount;
  wasAccount = accountNow();
  cameFrom = back || move !== drawnMove + 1 ? null : shownAt;
  drawnMove = move;
  shownAt = location.href;
  markSeen();
  // another row of the same build followed back: the page stays where it is
  const build = buildNow(), stays = Boolean(build) && build === wasBuild && !back;
  const place = back ? leftAt.get(shownAt) : null, to = place?.y ?? (stays ? wasY : 0);
  draw({ glide: true });
  scrollTo({ top: to, behavior: "instant" });
  if (stays && innerWidth <= 900) $("[data-trace]")?.scrollIntoView({ block: "start" });
  if (build && !stays && !back) $("[data-wiring]")?.classList.add("is-new");   // its lines are drawn in as it opens (assets/owner.css)
  if (["home", "built"].includes(roomNow())) { if (reminds) void showReminders(); void lookAgain(); }
  arrive();
  if (place) longBoxes().forEach((b, i) => { b.scrollTop = place.boxes[i] ?? 0; });
  if (toPanel) panelShown();
  toPanel = false;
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
// signing out: the server ends this device's session and clears its cookie, any sitting is forgotten, and the
// sign-in screen says so
document.addEventListener("click", async (e) => {
  if (!e.target.closest?.("[data-sign-out]")) return;
  live?.reset();
  half.clear();
  ownKind?.forget();
  sitForget();
  view = null;
  await signOut();
  history.replaceState(null, "", location.pathname);
  showSignin(WORDS.signedOut);
});
document.addEventListener("click", (e) => {
  // a branch on the tree, or its name, opens its account's page: the camera glides into the branch first
  const branch = e.target.closest?.(".tp-branch[data-account], .tp-name[data-account]");
  if (branch) {
    if (camera && branch.closest("[data-tree]")) camera.walk(branch.dataset.account);
    else location.hash = `account=${encodeURIComponent(branch.dataset.account)}`;
    return;
  }
  const leaf = e.target.closest?.(".tp-order, .tp-expected");
  if (leaf) { const out = $("[data-leaf]"); if (out) out.textContent = leaf.querySelector("title")?.textContent ?? ""; return; }
  // Settings (task 7f): YOUR PLAN's three links
  const act = e.target.closest?.("[data-plan-do]");
  if (act) { planDo({ do: act.dataset.planDo }, act); return; }
  if (e.target.closest?.("[data-plan-cancel]")) { const f = $("[data-plan-exit]"); if (f) { f.hidden = false; f.querySelector("textarea")?.focus(); } return; }
  if (e.target.closest?.("[data-plan-keep]")) { const f = $("[data-plan-exit]"); if (f) f.hidden = true; }
});
// Settings' drop folder (assets/owner-live.js): what a first read brought shows at once
live = mountLive({ api, seat: () => Boolean(sitLoad()), signedOut: () => showSignin(), newView: (v) => {
  // the screen the owner has moved on to is left as it is; what came with it is kept
  view = { ...v, ...("account" in (view ?? {}) ? { account: view.account } : {}), ...(view?.businessMap ? { businessMap: view.businessMap } : {}) };
  if (roomNow() === "wiring" || view.state === "setup") draw();
}, toSettings: () => { if (view?.state !== "setup" && roomNow() !== "wiring") location.hash = "wiring"; } });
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
// Settings' sign-in row: the owner's passkeys, from /api/signin. Not in a sitting: that row is the owner's own.
async function loadPasskeys(said = "") {
  const box = $("[data-passkeys]");
  if (!box || sitLoad()) return;
  const list = await passkeys.list().catch(() => null);
  if (!list) return;
  box.innerHTML = passkeysPanel(list);
  box.hidden = false;
  const out = $("[data-passkeys-said]");
  if (out) out.textContent = said;
}
document.addEventListener("click", async (e) => {
  const remove = e.target.closest?.("[data-passkey-remove]");
  const add = e.target.closest?.("[data-passkey-add]");
  const everywhere = e.target.closest?.("[data-sign-out-everywhere]");
  if (!remove && !add && !everywhere) return;
  const button = remove ?? add ?? everywhere;
  button.disabled = true;
  if (remove) {
    if (!confirmRemove(remove)) { button.disabled = false; return; }
    await passkeys.remove(remove.dataset.passkeyRemove);
    return loadPasskeys("Removed. That passkey no longer opens your business.");
  }
  if (add) {
    const r = await passkeys.add();
    return loadPasskeys(r.added ? "Added. This device signs in with it from now on." : r.say);
  }
  await passkeys.everywhere();
  sitForget();
  view = null;
  history.replaceState(null, "", location.pathname);
  showSignin("You're signed out on every device.");
});
// a removed passkey is gone for good, so the button asks once in place: a second press within five seconds removes it
let armed = null;
function confirmRemove(b) {
  const id = b.dataset.passkeyRemove;
  if (armed && armed.id === id && Date.now() - armed.at < 5000) { armed = null; return true; }
  armed = { id, at: Date.now() };
  b.textContent = "Press again to remove";
  setTimeout(() => { if (b.isConnected) b.textContent = "Remove"; }, 5000);
  return false;
}

// Settings' YOUR PEOPLE (docs/build/ACCESS.md): who else may open the business, what each sees, and who saw what
async function loadPeople(said = "") {
  const box = $("[data-people]");
  if (!box || sitLoad()) return;
  const { status, data } = await api("GET", null, "?people=1");
  if (status !== 200 || !data.people) return;
  const wasOpen = Boolean($(".pp-log[open]", box));
  box.innerHTML = peoplePanel(data);
  box.hidden = false;
  if (wasOpen) $(".pp-log", box)?.setAttribute("open", "");
  const out = $("[data-people-said]");
  if (out) out.textContent = said;
}
async function peopleDo(people) {
  const { status, data } = await api("POST", { people });
  if (status === 401) return showSignin();
  if (status === 200) return loadPeople(data.said);
  const out = $("[data-people-said]");
  if (out) out.textContent = data.say ?? "That didn't go through. Try it again.";
}
document.addEventListener("submit", (e) => {
  const f = e.target;
  if (!f.matches("[data-person-add], [data-person]")) return;
  e.preventDefault();
  const sees = { role: f.role.value, costs: f.costs.checked, prices: f.prices.checked };
  peopleDo(f.dataset.person ? { do: "change", id: f.dataset.person, ...sees } : { do: "add", name: f.name.value, email: f.email.value, ...sees });
});
document.addEventListener("change", (e) => {
  // a role sets where the two boxes start, for a new person and for one whose role changes, and says what it opens
  if (!e.target.matches("[data-person-add] [name=role], [data-person] [name=role]")) return;
  const f = e.target.form, r = ROLES[e.target.value], out = $("[data-role-said]", f) ?? $("[data-people-said]");
  f.costs.checked = r.costs; f.prices.checked = r.prices;
  out.textContent = r.means;
});
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-person-remove]");
  if (b && confirm("Remove them? They can't open your business from then on.")) peopleDo({ do: "remove", id: b.dataset.personRemove });
});

async function loadAlerts() {
  const box = $("[data-alerts]");
  if (!box) return;
  if (pushKey === undefined) {
    const { status, data } = await api("GET", null, "?push=1");
    if (status === 401) return showSignin();
    // a request that was lost is asked again the next time Settings opens
    if (status !== 200) { box.hidden = true; return; }
    pushKey = data.key ?? null;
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
      if (sub) {
        const { status } = await api("POST", { push: { off: sub.endpoint } });
        if (status !== 200) throw new Error("the server was not told");
        await sub.unsubscribe();
      }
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
  if (said) said.textContent = status === 200 ? (data.said ?? (plan.do === "pause" ? "Paused. Nothing is charged for a month." : "")) : (data.say ?? "That didn't go through. Try it again.");
  if (button && status !== 200) button.disabled = false;
}
document.addEventListener("submit", (e) => {
  if (!e.target.matches("[data-plan-exit]")) return;
  e.preventDefault();
  planDo({ do: "cancel", why: e.target.why.value });
});
// ── Built (docs/build/OWN.md; ready on day one, docs/build/FDE.md): a list ready for the owner kept, and a list taken out ──
document.addEventListener("click", async (e) => {
  // Keep: the request names the proposal by its key alone; the server works the list out again from the owner's own files
  const keep = e.target.closest?.("[data-own-keep]");
  if (keep) {
    const label = keep.textContent;
    keep.disabled = true;
    if (/^Turn it on/.test(label)) keep.textContent = "Turning it on…";
    const { status, data } = await api("POST", { own: { do: "keep", key: keep.dataset.ownKeep } });
    if (status === 401) return showSignin();
    // a page left open while the list was settled elsewhere comes back with where they are now
    if (data.view) {
      const name = $("[data-build]")?.dataset.build;
      view = data.view;
      if (businessNow() != null) await loadBusiness();
      draw();
      // turned on where it was built: the same screen shows it on, and the line to where they will see it is drawn in
      if (status === 200 && name && $("[data-build]")?.dataset.build === name) $("[data-wiring]")?.classList.add("is-on-now");
    } else { keep.disabled = false; keep.textContent = label; }
    const said = $("[data-yours-said]");
    if (said) said.textContent = status === 200 ? data.said : (data.say ?? "That didn't go through. Try it again.");
    return;
  }
  // an answer kept as a list (lib/ask.js): the question alone goes, and the server works the list out again
  const askKeep = e.target.closest?.("[data-answer-keep]");
  if (askKeep) {
    askKeep.disabled = true;
    const { status, data } = await api("POST", { own: { do: "keep", words: askKeep.dataset.answerKeep } });
    if (status === 401) return showSignin();
    const said = askKeep.parentElement.querySelector("[data-answer-said]");
    if (status === 200) { view = data.view; askKeep.remove(); said.innerHTML = '<a href="#built">Open it in Hubris</a>'; said.prepend(`${data.said} `); }
    else { askKeep.disabled = false; said.textContent = data.say ?? "That didn't go through. Try it again."; }
    return;
  }
  // Argo: a list changed since it was kept goes back to the version before its last change. One press, with nothing asked:
  // the one it replaces is kept, and the same press puts that one back
  const back = e.target.closest?.("[data-own-back]");
  if (back) {
    back.disabled = true;
    const { status, data } = await api("POST", { own: { do: "put_back", name: back.dataset.ownBack, ver: back.dataset.ownVer } });
    if (status === 401) return showSignin();
    if (status === 200 && data.open) history.replaceState(null, "", data.open);
    if (data.view) { view = data.view; if (businessNow() != null) await loadBusiness(); draw(); }   // put back, or changed since this was drawn
    else back.disabled = false;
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
    if (status === 200 && buildNow()) { view = data.view; return toBuilt({ said: data.said }); }
    if (status === 200) { view = data.view; if (businessNow() != null) await loadBusiness(); draw(); }
    else drop.disabled = false;
    const said = $("[data-yours-said]");
    if (said) said.textContent = status === 200 ? data.said : (data.say ?? "That didn't go through. Try it again.");
  }
});

// ── a box says how much it takes before anything is pressed: past that its button waits, and nothing typed is dropped (lib/said_most.js) ──
function fits(box) {
  const over = tooLong(box.value), form = box.form, button = form?.querySelector("button[type=submit]");
  let note = form?.querySelector("[data-most-said]");
  if (over && !note) { box.insertAdjacentHTML("afterend", '<p class="ow-over" role="status" data-most-said></p>'); note = form.querySelector("[data-most-said]"); }
  if (note) note.textContent = over;
  if (over) { box.setAttribute("aria-invalid", "true"); if (button) button.disabled = true; } else if (box.hasAttribute("aria-invalid")) { box.removeAttribute("aria-invalid"); if (button) button.disabled = false; }
}
document.addEventListener("input", (e) => { if (e.target.matches?.("textarea[data-most]")) fits(e.target); });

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
  const label = button.textContent;
  button.textContent = "One moment";
  const { status, data } = await api("POST", { gap: { do: "say", words, ...(form.dataset.instead ? { instead: form.dataset.instead } : {}) } });
  if (status === 401) return showSignin();
  // the page may have been drawn again while this was on its way: the words sent are cleared from the box that is there now
  const now = $("[data-gap-words]");
  if (status === 200) { halfSaid.clear(); box.value = ""; if (now && now.value.trim() === words) now.value = ""; if (data.view) view = data.view; button.disabled = false; button.textContent = label; intro.did("gap"); if (landOn(data.open)) return; draw();   /* one said before brings no new view: where it is opens */ if (data.give) llm.give(data.give); }
  else { button.disabled = false; button.textContent = label; if (landOn(data.open)) return; if (data.give) return llm.give(data.give); }   // said before: where it is opens
  // the room was drawn again on a yes, so what was said goes in the new box's line; on a no the words stay to be mended
  const said = $("[data-gap-said]");
  if (said) said.textContent = status === 200 ? data.said ?? "" : (data.say ?? "That didn't go through. Try it again.");
});
// an example about their own business goes in the box, and so do the words of a gap to say another way: the owner sends it
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-gap-try], [data-gap-again]");
  if (!b) return;
  const say = { words: b.dataset.gapTry ?? b.dataset.words, again: b.dataset.gapAgain };
  // the box is in Built: a bigger ask's own screen goes back to it with the words in
  if ($("[data-gap-words]")) fillGap(say); else toBuilt({ say });
});
function fillGap({ words, again }) {
  const box = $("[data-gap-words]");
  if (!box) return;
  box.value = words;
  fits(box);
  if (again) box.form.dataset.instead = again; else delete box.form.dataset.instead;
  box.focus();
  box.scrollIntoView({ block: "center" });
}
/** Built, opened with something to say in it, or with their words back in the box. */
let bring = null;
// beside what is said of a request just taken out: the press that puts it back
function undoGap(told) {
  const id = told?.back?.gap?.id, said = id && ($("[data-yours-said]") ?? $("[data-gap-said]"));
  if (said) said.append(" ", Object.assign(document.createElement("button"), { type: "button", className: "yr-gap-x", textContent: "Undo" }));
  if (said) said.lastElementChild.dataset.gapBack = id;
}
function toBuilt(what) { bring = what; location.hash = "built"; }
function arrive() {
  const b = bring;
  bring = null;
  if (b?.say) fillGap(b.say);
  const said = b?.said && $("[data-yours-said]");
  if (said) said.textContent = b.said;
  undoGap(b);
  if (b?.on) $("[data-wiring]")?.classList.add("is-on-now");
}
// Build's own screen (assets/build.js): what is moved on it, turned on, turned off or said
buildHere = mountBuild({ api, showSignin,
  async load(hash) {
    if (location.hash !== hash) { history.replaceState(history.state, "", hash); shownAt = location.href; }
    const { status, data } = await businessScreen();
    if (status === 200 && view) view = { ...view, businessMap: data };
    return { status, html: data?.html ?? "" };
  },
  async taken(data) {
    if (data.view) view = data.view;
    if (data.open && location.hash !== data.open) { history.replaceState(history.state, "", data.open); shownAt = location.href; }
    if (businessNow() != null) await loadBusiness();
    draw();
    const said = $("[data-yours-said]");
    if (said && data.said) said.textContent = data.said;
  } });
/** Where they land, from Hubris: the hand-over of their words, or what they pressed (docs/build/BUILD.md); setup shows its own next step. */
function landOn(address) {
  return address && (roomNow() === "built" || $("[data-bs]")) && view.state !== "setup" ? goTo(address) : false;
}
function goTo(address) {
  // the same address answers something else now: asked for again where they are
  if (location.hash === address) loadBusiness().then((got) => { if (got === 200) draw(); }); else location.hash = address;
  return true;
}
document.addEventListener("click", (e) => { const j = e.target.closest?.("[data-jump]"); if (j) $(j.dataset.jump)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" }); });
document.addEventListener("click", async (e) => {
  // a request taken out, asked first, or put back where it stood with the press beside what is said of it
  const out = e.target.closest?.("[data-gap-drop], [data-gap-back]"), back = out?.dataset.gapBack;
  if (!out) return;
  if (!back && !confirm("Take this request out of Hubris? Software written for it stays.")) return;
  out.disabled = true;
  const { status, data } = await api("POST", { gap: { do: back ? "back" : "drop", id: back ?? out.dataset.gapDrop } });
  if (status === 401) return showSignin();
  // on its own screen: a bigger ask, or one only ready, is gone with the words it was built from; one that is on stays
  if (status === 200 && buildNow() && $("[data-build-state]")?.dataset.buildState !== "on") { view = data.view; return toBuilt({ said: data.said, back: data.back }); }
  if (status === 200) { view = data.view; if (businessNow() != null) await loadBusiness(); draw(); }
  else out.disabled = false;
  const said = $("[data-yours-said]") ?? $("[data-gap-said]");
  if (said) said.textContent = status === 200 ? data.said : (data.say ?? "That didn't go through. Try it again.");
  undoGap(data);
});

// a wrong file, taken back out of the history it joined (lib/file_history.js)
document.addEventListener("click", async (e) => {
  const out = e.target.closest?.("[data-file-out]");
  if (!out) return;
  if (!confirm(`Take ${out.dataset.name} back out? Its lines go. What you had before it stays, and so does the software you built. You can put it back.`)) return;
  out.disabled = true;
  const { status, data } = await api("POST", { take_out: { kind: out.dataset.fileOut } });
  if (status === 401) return showSignin();
  if (status === 200) { view = data.view; draw(); }
  else out.disabled = false;
  const said = $("[data-said]");
  if (said) said.textContent = status === 200 ? data.said : (data.say ?? "That didn't go through. Try it again.");
  if (status === 200) undoFiles(data, said);
});

// is that column the invoice's number? Changed under the file's name, where it is listed (lib/passage_page.js)
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.(".mv-n [data-number-is]");
  if (!b) return;
  b.disabled = true;
  const { status, data } = await api("POST", { number: { kind: b.dataset.kind, heading: b.dataset.heading, is: b.dataset.numberIs === "yes" } });
  if (status === 401) return showSignin();
  if (status === 200) { view = data.view; await loadBusiness(); draw(); } else b.disabled = false;
  const said = $("[data-number-said]");
  if (said) { said.hidden = false; said.textContent = status === 200 ? data.said : (data.say ?? "That didn't go through. Try it again."); }
  if (status === 200) $(".mv-n [data-number-is]")?.focus({ preventScroll: true });
});

// "Since your last file": the invoices the newest file left out, said to be voided
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-file-gone]");
  if (!b) return;
  b.disabled = true;
  const { status, data } = await api("POST", { take_out: { kind: "invoices", gone: true } });
  if (status === 401) return showSignin();
  if (status === 200) { view = data.view; draw(); } else b.disabled = false;
  const said = $("[data-said]");
  if (said) said.textContent = status === 200 ? data.said : (data.say ?? "That didn't go through. Try it again.");
});

let resizing;
// drawing again empties every box, so a phone's keyboard opening (a new height, the same width) draws nothing, and a
// screen that did turn waits while the owner is writing, or has a document open to print
/** Something typed and not sent yet, in any box but this one. */
const typed = (but = null) => (document.activeElement !== but && document.activeElement?.matches("#app textarea, #app input"))
  || [...document.querySelectorAll("#app textarea, #app input:not([type=file])")].some((el) => el !== but && (el.type === "checkbox" ? el.checked !== el.defaultChecked : el.value !== el.defaultValue))
  || [...document.querySelectorAll("#app select")].some((el) => el.selectedIndex !== Math.max(0, [...el.options].findIndex((o) => o.defaultSelected)));
const writing = () => typed() || $("#app .ow-pick, [data-doc], [data-paperwork], [data-own-sheet-view], [data-kind-form]");
// only a new width changes the page. A phone's bars and its file chooser change the height, and drawing again then would take
// away the very button a file is being chosen with, and lose the file
addEventListener("resize", () => {
  clearTimeout(resizing);
  resizing = setTimeout(() => { if (innerWidth !== drawnAt && !writing()) { drawnAt = innerWidth; keepPicture(draw); } }, 150);
});
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => { /* installs later */ });
open();

// an order to a supplier, copied to paste into an email
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-stock-copy]");
  if (!b) return;
  const say = b.closest("[data-stock]")?.querySelector("[data-stock-said]");
  try { await navigator.clipboard.writeText(b.dataset.stockCopy); if (say) say.textContent = "Copied. Paste it into an email to the supplier."; }
  catch { if (say) say.textContent = "Select the order above and copy it."; }
});

// ── The owner's yes or no: to a join the map offers or a change their own AI proposed (on Today's card,
// lib/owner_needs_card.js, and on Your business), and what became of a draft their own AI kept. No tap here sends
// anything. One answer at a time, and none for a moment after the card is drawn again: the next one slides under the
// pointer, and a double click must not answer that one too ──
let answering = false, answeredAt = -Infinity;
const ANSWER_REST = 700;
document.addEventListener("click", async (e) => {
  const copy = e.target.closest?.("[data-draft-copy]");
  if (copy) {
    try { await navigator.clipboard.writeText(copy.dataset.draftCopy); copy.textContent = "Copied"; }
    catch { copy.textContent = "Select the words and copy them"; }
    return;
  }
  const b = e.target.closest?.("[data-join], [data-draft], [data-proposal]");
  if (!b || answering || performance.now() - answeredAt < ANSWER_REST) return;
  answering = true; b.disabled = true;
  const today = Boolean(b.closest("[data-needs]")), from = location.hash;
  const { status, data } = await api("POST", b.dataset.draft ? { draft: { id: b.dataset.draft, do: b.dataset.draftDo } }
    : b.dataset.proposal ? { proposal: { id: b.dataset.proposal, yes: b.dataset.proposalYes === "1", over: b.dataset.over, today: true } }
    : { join: { key: b.dataset.join, yes: b.dataset.joinYes === "1", today: true } }).catch(() => ({ status: 0, data: {} }));
  answering = false; b.disabled = false;
  if (status === 401) return showSignin();
  aiHere?.soon();
  // a list their own AI built, answered on its own screen: it opens as it now stands, or Built does
  if (status === 200 && data.open && buildNow()?.startsWith("ai:")) { if (data.view) view = data.view; bring = { said: data.said, on: true }; location.hash = data.open; answeredAt = performance.now(); return; }
  // and one that could not be answered as it was shown is drawn again on that screen, as it is now
  const again = status >= 400 && status < 500 && buildNow()?.startsWith("ai:");
  if (again) { if (data.view) view = data.view; await loadBusiness(); draw(); answeredAt = performance.now(); }
  else if (view && (data.view || data.html)) {
    // an account opened while the answer was on its way stays open: only what waits is taken from the reply
    const next = data.view && view.account ? { ...view, needs: data.view.needs, ...Object.fromEntries(["missing", "answers", "software", "lists", "stale"].map((k) => [k, data.view[k]])) } : data.view ?? view;
    // so does another page of the map opened meanwhile: the reply carries the one the answer was given on
    const away = Boolean(businessNow()) && location.hash !== from, map = data.html && !away ? { ...view.businessMap, html: data.html } : view.businessMap;
    view = { ...next, ...(map ? { businessMap: map } : {}) };
    if (!away) draw();
    answeredAt = performance.now();
  }
  // beside the card, where the tap was, on the line that card has of its own; at the top of Today once the last one is answered
  const said = (today && $("[data-needs-said]")) || $(today ? "[data-said]" : b.dataset.proposal ? "[data-business-said]" : `[data-join-said="${b.dataset.join?.split("|")[0]}"]`) || $("[data-join-said]") || $("[data-yours-said]");
  if (!said) return;
  said.textContent = data.said ?? data.say ?? "That didn't go through. Try it again.";
  if (today) { said.tabIndex = -1; said.focus({ preventScroll: true }); }
});
// a quote being written (lib/quote.js): one more line, its prices filled, or kept and opened as the page to print
document.addEventListener("click", (e) => {
  if (!e.target.closest?.("[data-quote-add]")) return;
  const rows = document.querySelectorAll("[data-quote-line]"), row = rows[rows.length - 1].cloneNode(true);
  for (const i of row.querySelectorAll("input")) i.value = "";
  row.querySelector(".qt-why")?.remove();
  row.lastElementChild.textContent = "";
  row.querySelector("[name=price]").placeholder = "Filled for you";
  rows[rows.length - 1].after(row);
  row.querySelector("input").focus();
});
// a line changed: its amount and the total are no longer so, and a price shown for another item or day is taken back
document.addEventListener("input", (e) => {
  const f = e.target.closest?.("form[data-quote]");
  if (!f) return;
  const rows = e.target.name === "date" ? f.querySelectorAll("[data-quote-line]") : [e.target.closest("[data-quote-line]")];
  for (const row of rows) {
    if (!row) continue;
    row.lastElementChild.textContent = "";
    const price = row.querySelector("[name=price]"), was = row.querySelector("[name=was]").value;
    if (e.target.name === "item" || e.target.name === "date") row.querySelector(".qt-why")?.remove();
    if (was.startsWith("f|") && price.value === price.defaultValue && (e.target.name === "item" || e.target.name === "date")) { price.value = ""; price.placeholder = "Filled for you"; }
  }
  f.querySelector(".qt-total").textContent = "";
  f.querySelector("[data-quote-said]").textContent = "";
});
document.addEventListener("submit", async (e) => {
  const f = e.target.closest?.("form[data-quote]");
  if (!f) return;
  e.preventDefault();
  const buttons = [...f.querySelectorAll("button")], said = f.querySelector("[data-quote-said]");
  if (buttons[0].disabled) return;
  for (const b of buttons) b.disabled = true;
  const lines = [...f.querySelectorAll("[data-quote-line]")].map((r) => Object.fromEntries([...r.querySelectorAll("input")].map((i) => [i.name, i.value])));
  // the form comes back without its empty lines, so they go first
  for (const r of f.querySelectorAll("[data-quote-line]")) if (!r.contains(document.activeElement) && [...r.querySelectorAll("input:not([type=hidden])")].every((i) => !i.value.trim())) r.remove();
  const at = [...f.querySelectorAll("input")].indexOf(document.activeElement);   // the box being typed in keeps its place
  // Enter in a box fills the prices: only a press of Keep keeps
  const keep = e.submitter?.dataset.quoteDo === "keep";
  const { status, data } = await api("POST", { quote: { do: keep ? "keep" : "price", customer: f.dataset.customer, date: f.elements.date.value, lines } });
  if (status === 401) return showSignin();
  if (status === 200 && data.go) { location.hash = data.go.slice(1); return; }
  if (status === 200 && view) { view = { ...view, businessMap: { html: data.html } }; draw(); $("form[data-quote]")?.querySelectorAll("input")[at]?.focus(); return; }
  // a press of Keep whose answer never came may have been kept
  said.textContent = data.say ?? (!lost(status) ? "That didn't go through. Try again in a minute." : keep ? "The connection dropped, so this may be kept already. Look at this customer's quotes before you keep it again." : "The connection dropped. Try again.");
  for (const b of buttons) b.disabled = false;
});
// many edits at once (lib/bulk_edit.js): the sheet keeps what is typed until it is saved
mountSheet({ root: $("#app"), api, showSignin, redraw: async () => { if (businessNow() != null && await loadBusiness()) draw(); } });
// a screen taken out as a spreadsheet, and the weekly report. A file travels as itself, not as JSON, so it is asked for apart
// from api(); a sitting opens no business screen, so it is always the signed-in person's own cookie that asks
mountGetOut({ root: $("#app"), post: (body) => api("POST", { ...body, report: { ...body.report, today: today() } }), signin: () => showSignin(),
  fetchFile: (query) => fetch(`/api/owner?business=${encodeURIComponent(query)}&today=${today()}`).catch(() => null),
  drawn: async (html) => {
    // the owner may have moved on while it was being kept: their screen stays, and the report is there when they open it
    if (!view) return;
    if (businessNow() === "report=1") { view = { ...view, businessMap: { html } }; draw(); scrollTo(0, 0); }
    // Today and Hubris say what the report is now
    const { status, data } = await api("GET"); if (status === 200) view = { ...data.view, businessMap: view.businessMap };
  } });
// a card moved on a board or a calendar (lib/board_page.js), and a board left open kept up with the others who move them
mountBoard({ root: $("#app"), api, showSignin, today, writing, drawnAt: () => view?.businessMap?.stamp ?? null,
  async redraw(still) {
    const from = location.hash;
    if (businessNow() == null) return false;
    const { status, data } = await businessScreen();
    if (status !== 200 || !view || location.hash !== from || !still()) return false;
    view = { ...view, businessMap: data };
    draw();
    return true;
  } });
// who has each row of a list, and what is yours (lib/work.js)
work = mountWork({ root: $("#app"), api, showSignin, address: () => businessNow() ?? "",
  shown(data) { if (!view) return; view = data.view ? { ...data.view, ...(view.businessMap ? { businessMap: view.businessMap } : {}) } : { ...view, businessMap: { html: data.html } }; if (!data.view) todayMoved = true; draw(); } });
// a row's name in "Who has it", or a card's where its tool shows it beside the board, opens what is under the table or the board
let toPanel = false;
const panelShown = () => $("[data-work-panel], .bd ~ .ws-lower .ws-details")?.scrollIntoView({ block: "center" });
document.addEventListener("click", (e) => {
  if (!e.target.closest?.('[data-work-open], .bd-t[href*="selected="]')) return;
  toPanel = true;
  if (e.target.closest("a").getAttribute("href") === location.hash) { toPanel = false; e.preventDefault(); panelShown(); }
});
// a document (lib/document_page.js): printed under its own name, so the saved PDF carries it and not the tab's
document.addEventListener("click", (e) => {
  const one = e.target.closest?.("[data-doc-one]");
  if (!one && !e.target.closest?.("[data-doc-print]")) return;
  const paper = $("[data-doc]"), tab = document.title;
  if (!paper) return;
  // one of several prints alone, under its own number
  const only = one && paper.querySelectorAll(".dc-paper")[one.dataset.docOne];
  only?.setAttribute("data-only", "");
  addEventListener("afterprint", () => { document.title = tab; only?.removeAttribute("data-only"); }, { once: true });
  document.title = only ? `Purchase order ${one.closest("li").querySelector("b").textContent}` : paper.dataset.doc;
  print();
});
// the document's words, handed to the phone's own share sheet with what was typed in its boxes; a line left empty is left off, a figure the document needs shows as a blank
if (navigator.share) document.documentElement.classList.add("can-share");
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-doc-share]");
  if (!b) return;
  const typed = [...document.querySelectorAll("[data-doc] [data-doc-slot]")].map((s) => s.textContent.trim());
  try { await navigator.share({ title: document.querySelector("[data-doc]").dataset.doc, text: filledIn(b.dataset.docShare, typed) }); } catch { /* they closed the sheet */ }
});
// a blank emptied again shows its hint, and is left off the printed page
document.addEventListener("input", (e) => {
  const slot = e.target.closest?.("[data-doc-slot]");
  if (slot && !slot.textContent.trim()) slot.textContent = "";
});
// an action on one thing: the form's boxes go as they were filled, and the server checks them against the map
document.addEventListener("submit", async (e) => {
  const f = e.target.closest?.("form[data-act]");
  if (!f) return;
  e.preventDefault();
  const btn = f.querySelector("[type=submit]");
  if (btn) btn.disabled = true;
  const args = Object.fromEntries(new FormData(f));
  const { status, data } = await api("POST", { act: { name: f.dataset.act, kind: f.dataset.kind, key: f.dataset.key, args, today: today() } });
  if (status === 401) return showSignin();
  if (status === 200) half.done(f);
  if (status === 200 && data.at) { history.replaceState(null, "", data.at); shownAt = location.href; }
  if (status === 200) todayMoved = true;   // Today is asked for again before it is next drawn
  if (status === 200 && view) { view = { ...view, businessMap: { html: data.html } }; draw(); if (f.dataset.act === "add_note") intro.did("note"); }
  const out = status === 200 ? $(".om-obj-acts") : f.querySelector("[data-act-said]");
  if (out && status === 200) out.insertAdjacentHTML("afterend", `<p class="ow-note ob-kept" role="status">${String(data.said ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c])}</p>`);
  else if (out) out.textContent = data.say ?? "That didn't keep, and what you wrote is still here. Try again in a minute.";
  // the box to put right, ready to type in
  if (data.field) f.querySelector(`[name="${CSS.escape(data.field)}"]`)?.focus();   // elements.item is a method, so not by elements[name]
  if (btn) btn.disabled = false;
});
// a kind of the business's own filled from a spreadsheet, looked at before it is kept
const redrawn = (html) => { todayMoved = true; if (view) { view = { ...view, businessMap: { html } }; draw(); } };
// paperwork for a whole list: looked over, made and opened to print
mountPaperwork({ today, post: (body) => api("POST", body), signin: () => showSignin(), drawn: redrawn });
const ownSheet = mountOwnSheet({ post: (body) => api("POST", body), signin: () => showSignin(), drawn: redrawn, undo: undoFiles });
// a kind of the business's own set up or changed, from a blank form or a sheet, which then fills it
const ownKind = mountOwnKind({ post: (body) => api("POST", body), signin: () => showSignin(), fill: ownSheet.open,
  drawn(html, at = null) { if (at != null) { history.replaceState(null, "", at); shownAt = location.href; } redrawn(html); } });
// a tool built or changed by hand, drawn on their own numbers on every change (lib/shape.js)
mountShape({ post: (body) => api("POST", body), signin: () => showSignin(),
  kept(data) {
    history.replaceState(null, "", `#business?tool=${encodeURIComponent(data.name)}`); shownAt = location.href;
    view = { ...data.view, businessMap: { html: data.html } }; draw(); scrollTo(0, 0);
    const said = $("[data-yours-said]"); if (said) said.textContent = data.said;
  } });
// many tools in Built: found by a word, and put in the owner's own groups (lib/shelf.js)
mountShelf({ post: (body) => api("POST", body), signin: () => showSignin(),
  async drawn(next, words) { view = next; if (businessNow() != null) await loadBusiness(); draw(); const said = $("[data-yours-said]"); if (said) said.textContent = words; } });
// a piece of software of their own: tried, turned on, worked in, changed (lib/software_door.js)
mountThreePart();
mountMoneyMap();
software = mountSoftware({ api, today, signin: () => showSignin(), address: businessNow, went: () => { todayMoved = true; },
  async fresh() { const { status, data } = await api("GET"); if (status === 200) { if (data.made) await askReminders(); view = { ...data.view, ...(view?.businessMap ? { businessMap: view.businessMap } : {}) }; draw(); } },
  html(html) { shownAt = location.href; if (view) view = { ...view, businessMap: { html, tool: true } }; } });
// software their own Claude wrote (lib/built/door.js), in its closed frame
made = mountMade({ api, signin: () => showSignin(), builds: () => view?.made != null && Boolean(view.ai?.on || $("[data-give-said]")),
  stands: () => view?.stands, moved: (now) => (now ? madeMoved() : (todayMoved = true, false)), wrote: (request, piece) => llm.wrote(request, piece),
  // a change of one, said on its own screen: kept as a request, with nothing on the page drawn again
  kept: (next) => { view = { ...next, ai: view?.ai ?? next.ai, ...(view?.businessMap ? { businessMap: view.businessMap } : {}) }; }, connected: () => Boolean(view?.ai?.used) });
// a page of several kept lists: made, changed, and left open on a screen, which checks itself (lib/pages.js)
pages = mountPages({ api, today, signin: () => showSignin(), address: businessNow,
  html(html) { if (view) { view = { ...view, businessMap: { html } }; draw(); } },
  shown(data, at) {
    if (location.hash !== at) history.replaceState(null, "", at);
    shownAt = location.href;
    view = { ...data.view, businessMap: { html: data.html ?? "" } }; draw(); scrollTo(0, 0);
    const said = $("[data-pages-said]"); if (said) said.textContent = data.said;
  } });
// the rules the owner sets (lib/rule_book.js): one kept opens its own page, one taken out goes back to Hubris
mountRules({ post: (body) => api("POST", body), signin: () => showSignin(),
  kept(data) {
    history.replaceState(null, "", data.id ? `#business?rule=${encodeURIComponent(data.id)}` : "#built"); shownAt = location.href;
    view = { ...data.view, ...(data.html ? { businessMap: { html: data.html } } : {}) }; draw(); scrollTo(0, 0);
    const said = $(data.id ? "[data-rule-said]" : "[data-yours-said]"); if (said) said.textContent = data.said;
  } });
// what the names on their invoices are (lib/line_names.js): one press keeps every row as it stands
document.addEventListener("submit", async (e) => {
  const f = e.target.closest?.("form[data-names-form]");
  if (!f) return;
  e.preventDefault();
  const button = f.querySelector("[type=submit]"), from = location.hash, said = f.querySelector("[data-names-said]");
  button.disabled = true;
  const { status, data } = await api("POST", { names: { set: Object.fromEntries(new FormData(f)), on: from.replace(/^#business\??/, "") } }).catch(() => ({ status: 0, data: {} }));
  if (status === 401) return showSignin();
  if (status !== 200) { button.disabled = false; if (said) said.textContent = data.say ?? "That didn't keep. Try again in a minute."; return; }
  // moved to another screen while it was kept: it is kept, and that screen stays
  const stays = location.hash === from;
  view = { ...data.view, businessMap: stays ? { ...view.businessMap, html: data.html } : view.businessMap };
  if (!stays) return;
  draw();
  const told = $("[data-names-said]") ?? $("[data-business-said]");
  if (told) told.textContent = data.said;
});
// what the owner tells Hubris to remember (lib/memory.js): a note, a document, or one taken out
async function sendMemory(memory, button) {
  if (button) button.disabled = true;
  const from = location.hash;
  const { status, data } = await api("POST", { memory });
  if (status === 401) return showSignin();
  // moved to another screen while it was kept: it is kept, and that screen stays
  if (location.hash !== from) return;
  // what is half written in the other form is put back after the screen is drawn again
  const half = [...document.querySelectorAll("form[data-memory-form]")].filter((f) => f !== button?.form).map((f) => [f.dataset.memoryForm, [...new FormData(f)]]);
  if (status === 200 && view) { view = { ...view, businessMap: { html: data.html } }; draw(); }
  else if (button) button.disabled = false;
  if (status === 200) for (const [name, boxes] of half) for (const [k, v] of boxes) { const box = $(`form[data-memory-form="${name}"]`)?.elements[k]; if (box) box.value = v; }
  const said = $("[data-memory-said]");
  if (said) said.textContent = data.said ?? data.say ?? "That didn't keep. Try again in a minute.";
}
document.addEventListener("submit", (e) => {
  const f = e.target.closest?.("form[data-memory-form]");
  if (!f) return;
  e.preventDefault();
  sendMemory({ do: f.dataset.memoryForm, ...Object.fromEntries(new FormData(f)) }, f.querySelector("[type=submit]"));
});
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-memory-forget]");
  if (!b || !confirm("Take this out? It won't come up in a search again.")) return;
  sendMemory({ do: "forget", id: b.dataset.memoryForget }, b);
});
// a text file fills the form, so the owner reads what will be kept before keeping it
document.addEventListener("change", async (e) => {
  const input = e.target.closest?.("[data-memory-file]"), file = input?.files?.[0];
  if (!file) return;
  const f = input.closest("form");
  f.elements.text.value = await file.text();
  if (!f.elements.name.value) f.elements.name.value = file.name;
  input.value = "";
});
document.addEventListener("submit", (e) => {
  const f = e.target.closest?.("[data-business-search], .ob form[role=search]");
  if (!f) return;
  e.preventDefault();
  const q = String(new FormData(f).get("q") ?? "").trim();
  location.hash = q ? `business?q=${encodeURIComponent(q)}` : "business";
});

// ── Papers (docs/build/PAPER.md): PDFs, photos and saved emails sent to be read, and the owner's answer to one that does
// not add up. Photos chosen together go as one request, the pages of one paper; each PDF or email goes on its own ──
const isPaper = (f) => /\.(pdf|eml|jpe?g|png|webp|gif|heic|heif)$/i.test(f.name) || /^(image\/|application\/pdf|message\/rfc822)/.test(f.type);
const isPhoto = (f) => !/\.(pdf|eml)$/i.test(f.name) && !/pdf|rfc822/.test(f.type);
const MAX_SEND = 4_200_000;   // characters in one request, under the host's limit
const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^[^,]*,/, "")); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
/** A phone's photo is many times larger than reading it needs: its long side is brought to `side` and it is saved again. */
async function smaller(file, side, quality) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return base64(await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/jpeg", quality)));
}
async function photoPages(files) {
  for (const [side, quality] of [[2200, 0.85], [1800, 0.75], [1500, 0.65]]) {
    const pages = [];
    for (const f of files) pages.push({ name: f.name, data: await smaller(f, side, quality) });
    if (pages.reduce((s, p) => s + p.data.length, 0) <= MAX_SEND) return pages;
  }
  return null;
}
const papersSay = (t) => { const out = $("[data-papers-said]"); if (out) out.textContent = t; };
/** The screen drawn again, with what the owner has typed into a paper and not sent yet still in its box. */
function keepTyped(redraw) {
  const typed = [...document.querySelectorAll("form[data-paper]")].flatMap((f) => [...f.elements].filter(changed).map((el) => ({ form: f.dataset.paper, name: el.name, value: el.value, was: el.defaultValue })));
  const on = document.activeElement?.closest?.("form[data-paper]"), at = on ? { form: on.dataset.paper, name: document.activeElement.name } : null;
  redraw();
  const find = (t) => [...(document.querySelector(`form[data-paper="${CSS.escape(t.form)}"]`)?.elements ?? [])].find((el) => el.name && el.name === t.name);
  for (const t of typed) { const el = find(t); if (!el) continue; if (el.type === "checkbox") el.checked = true; else if (el.tagName === "SELECT" || el.defaultValue === t.was) el.value = t.value; }
  if (at) find(at)?.focus({ preventScroll: true });
}
/** A box that no longer holds what the page drew in it. */
const changed = (el) => Boolean(el.name) && (el.type === "checkbox" ? el.checked : el.tagName === "SELECT" ? Boolean(el.value) : el.value !== el.defaultValue);
const showMap = (html) => { if (view) { view = { ...view, businessMap: { html } }; keepTyped(draw); } };
let sendingPapers = false;
async function sendPapers(files) {
  if (sendingPapers) return;
  sendingPapers = true;
  try {
    // the Papers screen first, so what is said has a place
    if (businessNow() !== "papers=1") { const from = location.href; history.pushState(null, "", "#business?papers=1"); const got = await loadBusiness(); if (got !== 200) { history.replaceState(null, "", from); if (got !== 401) sayLost(); return; } shownAt = location.href; draw(); }
    if ($("[data-papers-off]")) return;   // nothing here reads one yet: the screen says so, once, and what to send instead
    const photos = files.filter(isPhoto), sum = { read: 0, used: 0, ask: 0, left: 0, notes: [] };
    const sets = [...files.filter((f) => !isPhoto(f)).map((f) => ({ name: f.name, pages: async () => (f.size * 4 / 3 > MAX_SEND ? null : [{ name: f.name, data: await base64(f) }]) })),
      ...(photos.length ? [{ name: photos.length === 1 ? photos[0].name : `${photos.length} photos`, pages: () => photoPages(photos) }] : [])];
    for (const [i, set] of sets.entries()) {
      papersSay(`${sentSaid(sum)} Reading ${set.name}${sets.length > 1 ? `, ${i + 1} of ${sets.length}` : ""}. A long one takes up to two minutes.`.trim());
      $(".ow-pulse")?.classList.add("is-reading");
      let pages = null, bad = null;
      try { pages = await set.pages(); } catch { bad = `I can't open ${set.name} here. Save it as a JPG or a PDF and send that.`; }
      if (!pages) { sum.notes.push(bad ?? `${set.name} is larger than I take in one go, which is 3 MB. Send fewer pages at a time.`); continue; }
      let status = 0, data = {};
      try { ({ status, data } = await api("POST", { paper: { do: "send", pages } })); } catch { /* the request never arrived */ }
      if (status === 401) return showSignin();
      if (status === 200) { showMap(data.html); for (const k of ["read", "used", "ask", "left"]) sum[k] += data.sent[k]; sum.notes.push(...data.sent.notes); }
      else sum.notes.push(`${sets.length > 1 ? `${set.name}: ` : ""}${data.say ?? "That didn't go through. Try it again."}`);
    }
    $(".ow-pulse")?.classList.remove("is-reading");
    papersSay(sentSaid(sum));
  } finally { sendingPapers = false; }
}
document.addEventListener("change", (e) => { if (e.target.matches?.("[data-papers]") && e.target.files.length) { const files = [...e.target.files]; e.target.value = ""; sendPapers(files); } });
/** The boxes the owner changed, and only those: { date, total, way, lines: [{ at, qty, ... }], charges, add }. */
function paperFix(form) {
  const fix = {}, lists = { line: new Map(), charge: new Map(), add: new Map() };
  for (const el of form.elements) {
    if (!changed(el)) continue;
    const [list, at, key] = el.name.split(".");
    if (!key) { fix[el.name] = el.value; continue; }
    const row = lists[list].get(at) ?? lists[list].set(at, { at: Number(at) }).get(at);
    row[key] = el.type === "checkbox" ? true : el.value;
  }
  return { ...fix, lines: [...lists.line.values()], charges: [...lists.charge.values()], add: [...lists.add.values()] };
}
async function paperDo(asked, where, button) {
  button.disabled = true;
  const { status, data } = await api("POST", { paper: asked });
  if (status === 401) return showSignin();
  // what was typed for this paper has been answered: only the others' boxes are kept
  if (status === 200) { button.closest("form")?.removeAttribute("data-paper"); showMap(data.html); $("[data-papers-said]")?.scrollIntoView({ block: "center" }); return; }
  button.disabled = false;
  if (where) where.textContent = data.say ?? "That didn't go through. Try it again.";
}
document.addEventListener("submit", (e) => {
  const f = e.target.closest?.("form[data-paper]");
  if (!f) return;
  e.preventDefault();
  const b = e.submitter ?? f.querySelector("[type=submit]");
  paperDo({ do: b.value === "keep" ? "keep" : "fix", n: Number(f.dataset.paper), fix: paperFix(f) }, f.querySelector("[data-paper-said]"), b);
});
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-paper-do]");
  if (b && !b.disabled) paperDo({ do: b.dataset.paperDo, ...(b.dataset.n ? { n: Number(b.dataset.n) } : {}), ...(b.dataset.name ? { name: b.dataset.name } : {}) }, $("[data-papers-said]"), b);
});
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-paper-drop]");
  if (!b || b.disabled) return;
  if (!confirm("Take this paper out? Its lines leave your business.")) return;
  paperDo({ do: "drop", n: Number(b.dataset.paperDrop) }, b.closest("form")?.querySelector("[data-paper-said]") ?? $("[data-papers-said]"), b);
});

// a change tried on one thing (lib/what_if.js): the percents go in the address, so Back returns to the page as it was
document.addEventListener("submit", (e) => {
  const f = e.target.closest?.("form[data-try]");
  if (!f) return;
  e.preventDefault();
  const said = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, String(v).trim()]));
  // a list's own address, its filters with it, or the page of the one thing
  const to = f.dataset.to ? Object.fromEntries(new URLSearchParams(f.dataset.to.replace(/^#?business\??/, ""))) : { thing: f.dataset.kind, key: f.dataset.key };
  location.hash = `business?${new URLSearchParams({ ...to, ...said })}`;
});

/**
 * Pointing at a box of the map, or at what is built on it, lights what it is joined to and quiets the rest (lib/ontology_page.js). A box that is
 * pressed stays lit and says what it is under the drawing; pressed again, or by its own button there, it opens.
 */
let picked = null;
const lightMap = (e) => {
  const map = $(".om-graph"); if (!map) return;
  const on = e?.target.closest?.("[data-reads], .om-word, .om-edge") ?? (picked ? map.querySelector(`[data-k="${CSS.escape(picked)}"]`) : null) ?? e?.target.closest?.(".om-node");
  const lit = on?.dataset.k ? [on.dataset.k] : on?.dataset.a ? [on.dataset.a, on.dataset.b] : on?.dataset.reads?.split(" ") ?? [], near = new Set(lit), one = Boolean(on?.dataset.k);
  for (const x of map.querySelectorAll("[data-a]")) {
    const { a, b } = x.dataset, yes = one ? lit.includes(a) || lit.includes(b) : lit.includes(a) && lit.includes(b);
    x.classList.toggle("om-on", yes);
    if (yes) near.add(a).add(b);
  }
  for (const x of map.querySelectorAll("[data-k]")) x.classList.toggle("om-on", near.has(x.dataset.k));
  map.classList.toggle("om-on", lit.some((k) => map.querySelector(`[data-k="${CSS.escape(k)}"]`)));
};
for (const what of ["pointerover", "focusin"]) document.addEventListener(what, lightMap);
function pickBox(kind, { look = true } = {}) {
  const panel = kind && $(`.om-pick[data-pick="${CSS.escape(kind)}"]`);
  picked = panel ? kind : null;
  for (const p of document.querySelectorAll(".om-pick")) p.hidden = p !== panel;
  for (const b of document.querySelectorAll(".om-node[data-k]")) { const is = b.dataset.k === picked; b.setAttribute("aria-expanded", String(is)); b.classList.toggle("is-picked", is); }
  lightMap();
  if (panel && look) panel.scrollIntoView({ block: "nearest", behavior: "instant" });
}
document.addEventListener("click", (e) => {
  const t = e.target, box = t.closest?.(".om-node[data-k]"), go = t.closest?.("[data-pick-go]"), gap = t.closest?.("[data-pick-gap]");
  if (box && !e.metaKey && !e.ctrlKey && !e.shiftKey && box.dataset.k !== picked) { e.preventDefault(); pickBox(box.dataset.k); }
  // the sign on a line opens the end of it that has the fewer lines: there what it joins is not one of a dozen
  else if (t.closest?.(".om-word")) { const { a, b } = t.closest(".om-word").dataset, of = (k) => document.querySelectorAll(`.om-word:is([data-a="${CSS.escape(k)}"], [data-b="${CSS.escape(k)}"])`).length; pickBox(of(b) < of(a) ? b : a); }
  else if (go) { pickBox(go.dataset.pickGo); $(`.om-node[data-k="${CSS.escape(go.dataset.pickGo)}"]`)?.focus({ preventScroll: true }); }
  else if (gap) {
    const row = $(`[data-gap-row="${CSS.escape(gap.dataset.pickGap)}"]`), more = row?.closest("details"); if (more) more.open = true;
    if (row?.closest(".om-next")) pickBox(null);   // what is missing stands under the panel there
    row?.scrollIntoView({ block: "center" }); row?.querySelector("[data-gap-build], .op-un-b a")?.focus({ preventScroll: true });
  } else if (picked && (t.closest?.("[data-pick-close]") || (t.closest?.(".om-graph-w") && !t.closest(".om-node")))) { const was = picked; pickBox(null); if (t.closest("[data-pick-close]")) $(`.om-node[data-k="${CSS.escape(was)}"]`)?.focus({ preventScroll: true }); }
});
/** The drawing nearer, farther, or whole again in the window it has. */
document.addEventListener("click", (e) => {
  const press = e.target.closest?.("[data-zoom]"), map = press && press.closest(".om-canvas")?.querySelector(".om-graph"); if (!map) return;
  const [,, wide, high] = map.getAttribute("viewBox").split(" ").map(Number), fit = press.dataset.zoom === "fit", to = fit ? 1 : Math.min(2, Math.max(0.5, map.getBoundingClientRect().width / wide * (press.dataset.zoom === "in" ? 1.25 : 0.8)));
  map.classList.toggle("is-zoomed", !fit); map.setAttribute("width", Math.round(wide * to)); map.setAttribute("height", Math.round(high * to));
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && picked && !document.querySelector("dialog[open]")) pickBox(null); });
