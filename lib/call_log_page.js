/**
 * The call log page: one self-contained HTML file for Hagen's dials, written by
 * scripts/call-log.mjs to leads/call-log.html. leads/ is gitignored and nothing under it is served
 * (the same way brands/<code>/black-box.html is kept local), so no call list, record or number goes
 * into git or onto the site.
 *
 * The page inlines lib/call_log.js (a page opened from disk cannot import a module), keeps the log in
 * localStorage, and exports and imports it as CSV. It sends nothing anywhere: no fetch, no form posts.
 *
 * Kept safe on purpose:
 *   - every write re-reads storage first and changes one call by its id, and a change made in
 *     another tab is picked up, so two open tabs never overwrite each other;
 *   - the log and its clearing live under one key, hubricon.calllog.v3, written whole ({ v: 3, log, cleared }),
 *     so a clearing always fits where the bigger log was. A log kept under the old key hubricon.calllog.v2 is
 *     moved once, and a note that is not a log is left there: an older build that reads it takes it for a log
 *     it cannot read and writes nothing, and one that overwrites that key without reading it
 *     (b4e115f's clear step) cannot reach the new key;
 *   - a write the browser refuses puts up a red banner that stays, and stops the dialling, until
 *     the log is exported;
 *   - undo takes back only the last call or answer, only while its 5-second notice shows, and never
 *     moves the screen off the lead the phone is calling.
 *
 * On load, "Due today" (lib/call_log.js dueBy, callbacksBy): the owners past the call whose next step
 * is due, each with the one question and Yes / No / not yet, and the callbacks set for today. The
 * evening view (F) opens with the PMF line, "Renewed past month one: n of 3", and the owners at each
 * step; under it the calls, Today or All.
 *
 *   pageHtml({ libSource, listCsv, listName }) -> the HTML
 */

/** lib/call_log.js as a plain script: its `export` words dropped, its functions left in scope. */
export function inlineLib(src) {
  return String(src).replace(/^export\s+(?=(?:async\s+)?function|const|let|class)/gm, "");
}

/** A string safe inside a <script> block: JSON, with every "<" escaped so "</script>" cannot end it. */
const scriptSafe = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

export function pageHtml({ libSource, listCsv = null, listName = null, builtAt = new Date().toISOString() }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Call log</title>
<style>
  :root { --ink:#0d1b2a; --mute:#5b6b7b; --line:#d8dee6; --bg:#f6f8fb; --card:#fff; --blue:#1f5fd6; --hit:#127a3a; --miss:#b3261e; }
  * { box-sizing: border-box; }
  body { margin:0; font:16px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; color:var(--ink); background:var(--bg); }
  main { max-width:560px; margin:0 auto; padding:12px 16px 120px; }
  header { display:flex; justify-content:space-between; align-items:baseline; gap:8px; flex-wrap:wrap; }
  h1 { font-size:18px; margin:4px 0; }
  .mute { color:var(--mute); font-size:14px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:14px; margin:12px 0; }
  .lead { font-size:22px; font-weight:700; margin:0; }
  .dial { display:block; text-align:center; background:var(--blue); color:#fff; font-size:22px; font-weight:700; padding:18px; border-radius:12px; text-decoration:none; margin:12px 0; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
  button { font:inherit; border:1px solid var(--line); background:#fff; border-radius:10px; padding:14px 10px; min-height:52px; cursor:pointer; color:var(--ink); }
  button.big { grid-column:1 / -1; font-size:20px; font-weight:700; background:var(--ink); color:#fff; min-height:64px; }
  button.on { border-color:var(--blue); outline:2px solid var(--blue); }
  button.card-saved { border-color:var(--hit); color:var(--hit); font-weight:700; }
  .chips { display:flex; flex-wrap:wrap; gap:6px; margin:6px 0; }
  .chips button, .chips a.btn { min-height:40px; padding:8px 10px; font-size:14px; }
  a.btn { display:inline-flex; align-items:center; border:1px solid var(--blue); background:#fff; border-radius:10px; color:var(--blue); font-weight:700; text-decoration:none; }
  textarea, input { width:100%; font:inherit; padding:10px; border:1px solid var(--line); border-radius:10px; }
  textarea { min-height:96px; }
  table { width:100%; border-collapse:collapse; font-size:14px; }
  td, th { text-align:left; padding:6px 4px; border-bottom:1px solid var(--line); }
  td.n, th.n { text-align:right; font-variant-numeric:tabular-nums; }
  .drop { color:var(--miss); font-weight:700; }
  .banner { background:var(--miss); color:#fff; padding:12px 14px; border-radius:10px; font-weight:700; }
  .toast { position:fixed; left:50%; bottom:16px; transform:translateX(-50%); background:var(--ink); color:#fff; padding:12px 16px; border-radius:10px; }
  .hidden { display:none; }
  details summary { cursor:pointer; color:var(--mute); font-size:14px; }
  #dueBox > summary { color:var(--ink); font-size:16px; }
  .due { border-top:1px solid var(--line); padding:10px 0; }
  .due:first-of-type { border-top:0; }
  .due a { font-weight:700; font-size:18px; color:var(--blue); }
  .grid3 { display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px; margin-top:6px; }
  .grid3 button { min-height:48px; padding:8px 6px; font-size:14px; }
  .switch { display:flex; gap:6px; margin:12px 0 4px; }
  .switch button { min-height:40px; padding:6px 14px; }
  .group td { font-weight:700; color:var(--mute); padding-top:10px; }
  kbd { font-size:12px; border:1px solid var(--line); border-radius:4px; padding:0 4px; color:var(--mute); }
</style>
</head>
<body>
<main>
  <header>
    <h1>Call log</h1>
    <span class="mute" id="today"></span>
  </header>
  <div class="banner hidden" id="banner">This browser refused to keep the last call. Export the log now (E); dialling waits until it is exported.</div>
  <section class="card hidden" id="due">
    <details id="dueBox" open><summary><b id="dueHead"></b> <span class="mute">(tap to fold)</span></summary>
    <div id="dueRows"></div></details>
  </section>

  <section class="card" id="opener">
    <b>Opener today: <span id="openerKey"></span></b> <span class="mute">(tap to change)</span>
    <div class="chips" id="openerChips"></div>
    <div id="openerText"></div>
  </section>

  <section class="card hidden" id="now">
    <p class="lead" id="leadName"></p>
    <div id="leadAsk"></div>
    <div class="mute" id="leadLine"></div>
    <div class="mute" id="leadWhy"></div>
    <details id="leadMore"><summary>Every column</summary><table id="leadExtra"></table></details>
    <a class="dial" id="dial" href="#">Dial</a>
    <div class="grid" id="quick">
      <button class="big" data-stage="no_answer">No answer, dial next <kbd>Space</kbd></button>
      <button data-stage="gatekeeper">Not the owner, next <kbd>G</kbd></button>
      <button data-stage="bad_number">Bad number, next <kbd>B</kbd></button>
    </div>
    <p class="mute">The owner on the line: the furthest the call got</p>
    <div class="grid" id="owner">
      <button data-stage="reached">No, or hung up <kbd>1</kbd></button>
      <button data-stage="heard">Heard the opener <kbd>2</kbd></button>
      <button data-stage="opened">Opened /money or /start on the call <kbd>3</kbd></button>
      <button data-stage="card" class="card-saved">Card saved <kbd>4</kbd></button>
    </div>
    <div id="after" class="hidden">
      <div class="chips"><button id="named">Named an amount or a person <kbd>M</kbd></button> <a class="btn" id="textLink" href="#">Text him the /money link (logs it as texted) <kbd>T</kbd></a> <button id="texted" class="hidden">Logged as texted. Not sent? Take it back</button></div>
      <p><b>His cell</b> <span class="mute">(optional: the text goes here instead of the list number)</span> <span class="mute" id="textWhich"></span></p>
      <input id="cell" inputmode="tel" placeholder="his own cell number">
      <p><b>The owner's words</b>, word for word <kbd>W</kbd></p>
      <textarea id="words" placeholder="What the owner said, as it was said"></textarea>
      <p><b>Amount named</b> <span class="mute">(owed to the owner, in dollars: 3500, $3.5k)</span> <span class="mute" id="amountRead"></span></p>
      <input id="amount" inputmode="decimal" placeholder="e.g. 3500">
      <p><b>Reason for no</b></p><div class="chips" id="reasons"></div>
      <p><b>Takes cards with</b></p><div class="chips" id="tools"></div>
      <p><b>Call back</b></p><div class="chips" id="callbacks"></div>
      <div class="grid"><button class="big" id="next">Next, dial <kbd>N</kbd></button></div>
    </div>
  </section>

  <section class="card hidden" id="pick"><b>Pick the call list</b> <span class="mute">at the bottom of the page to start, or build it into this page with npm run call-log.</span></section>

  <section class="card hidden" id="empty"><b>The list is done for now.</b> <span class="mute">Every lead is dialled, finished, resting before a retry, or waiting on a callback time.</span></section>

  <section class="card">
    <div class="grid">
      <button id="showFunnel">Evening view <kbd>F</kbd></button>
      <button id="export">Export the log (CSV) <kbd>E</kbd></button>
      <button id="archive" disabled style="grid-column:1 / -1">After exporting: clear rings older than 30 days (owner calls and answers stay)</button>
    </div>
    <p class="mute"><label for="importFile">Import an exported log (merged, each call once):</label></p>
    <input type="file" id="importFile" accept=".csv,text/csv">
  </section>

  <section class="card" id="load">
    <label for="file"><b>Call list</b> <span class="mute" id="listName"></span></label>
    <input type="file" id="file" accept=".csv,text/csv">
    <p class="mute" id="listNote"></p>
  </section>

  <p class="mute">On this computer only: the log lives in this browser and goes nowhere. Export it every evening; that file is the only other copy, and Import reads it back.</p>

  <section class="card hidden" id="funnel"></section>
</main>
<div class="toast hidden" id="toast"></div>

<script>
${inlineLib(libSource)}

const EMBEDDED = ${scriptSafe(listCsv)};
const EMBEDDED_NAME = ${scriptSafe(listName)};
const BUILT_AT = ${scriptSafe(builtAt)};
const LIST_KEY = "hubricon.calllog.list", NAME_KEY = "hubricon.calllog.listname", OPENER_KEY = "hubricon.calllog.opener";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const today = () => localDay(new Date());

let leads = [];
let current = null;      // the lead on screen
let pinned = null;       // the key of the lead the phone was sent to dial: it stays on screen until logged
let openId = null;       // the id of the owner call being filled in
let undoable = null;     // { id, until }: the one call undo may take back
let failed = false;      // a write the browser refused: dialling waits for an export
let toastTimer = null;

// ---- storage: the log and its clearing under one key, { v: 3, log, cleared }, always written whole.
// Every write re-reads it first and changes one call, so two tabs never clobber; a store that cannot be
// read is never written over: the banner shows and every write is refused
let unreadable = false;
const BANNER_FULL = "This browser refused to keep the last call. Export the log now (E); dialling waits until it is exported.";
function banner(msg) { $("banner").textContent = msg; $("banner").classList.remove("hidden"); }
function readStore() {
  try {
    const v = JSON.parse(localStorage.getItem(LOG_KEY) ?? "[]");
    if (Array.isArray(v)) return { log: v, cleared: null };
    if (v && Array.isArray(v.log)) return { log: v.log, cleared: v.cleared ?? null };
    throw new Error("not a log");
  } catch { unreadable = true; failed = true; banner("The log in this browser cannot be read, so nothing is written over it. Export nothing; ask for help before dialling on."); return { log: [], cleared: null }; }
}
function writeStore(st) {
  if (unreadable) return false;
  try { localStorage.setItem(LOG_KEY, JSON.stringify({ v: 3, log: st.log, cleared: st.cleared })); return true; }
  catch { failed = true; banner(BANNER_FULL); return false; }
}
const readLog = () => readStore().log;
/** What the clearings folded in (lib/call_log.js archive), kept with the log. */
const readCleared = () => readStore().cleared;
function change(fn) { const st = readStore(); if (unreadable) return false; fn(st.log); return writeStore(st); }
// a log kept under the old key by an older build is moved to the new key once, and the old key is left holding a
// note that is not a log: an older build still open (or opened from disk later) reads it as unreadable and writes nothing
{ const m = migrateLog(localStorage);
  if (m === "nospace") { unreadable = true; failed = true; banner("This browser has no room to copy the log to its new place. The log is safe where it was. Open the page you used before, export the log there (E), clear its old rings, then open this page again."); }
  else if (m === "unreadable") { unreadable = true; failed = true; banner("The log in this browser cannot be read, so nothing is written over it. Export nothing; ask for help before dialling on."); } }
const findOpen = (log) => log.find((e) => e.id === openId) ?? null;
window.addEventListener("storage", (e) => { if (e.key === LOG_KEY) render(); });

function toast(msg, withUndo, more = "", ms = 5000) {
  const t = $("toast");
  t.innerHTML = esc(msg) + (withUndo ? ' <button id="undo" style="min-height:0;padding:4px 8px;margin-left:8px">Undo <kbd>Z</kbd></button>' : "") + more;
  t.classList.remove("hidden");
  if (withUndo) $("undo").onclick = undoLast;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.add("hidden"); undoable = null; }, ms);
}

function loadList(text, name, picked, how = picked ? "picked here" : "built into this page") {
  try {
    const r = readList(text);
    leads = r.leads;
    if (picked) { try { localStorage.setItem(LIST_KEY, text); localStorage.setItem(NAME_KEY, name ?? ""); localStorage.setItem(LIST_KEY + ".at", new Date().toISOString()); } catch { toast("This list is too big to keep in the browser: build it into the page with npm run call-log."); } }
    $("listName").textContent = name ? "(" + name + ", " + how + ")" : "";
    $("listNote").textContent = r.leads.length + " leads, name from \\u201c" + r.nameCol + "\\u201d, number from \\u201c" + r.phoneCol + "\\u201d" + (r.skipped ? "; " + r.skipped + " rows with no 10-digit number left out" : "") + ".";
    pinned = null;
    render();
  } catch (e) { $("listNote").textContent = e.message; }
}

function opener() { try { return localStorage.getItem(OPENER_KEY + "." + today()) || openerFor(today()); } catch { return openerFor(today()); } }
function renderOpener() {
  const o = opener();
  $("openerKey").textContent = o;
  $("openerText").textContent = OPENERS[o];
  $("openerChips").innerHTML = ["A", "B", "C"].map((k) => '<button data-opener="' + k + '"' + (k === o ? ' class="on"' : "") + ">" + k + "</button>").join("");
}

function render() {
  const log = readLog();
  renderDue(log);
  if (!$("funnel").classList.contains("hidden")) renderFunnel(log);
  $("today").textContent = today() + " \\u00b7 " + dialsOf(log).filter((e) => e.day === today()).length + " dials today";
  renderOpener();
  const q = queue(leads, log, new Date(), readCleared());
  const open = findOpen(log);
  // an owner call being filled in, then the lead the phone was sent to, stay on screen until logged
  current = (open && leads.find((l) => l.key === open.key)) || (pinned && leads.find((l) => l.key === pinned)) || q[0] || null;
  $("now").classList.toggle("hidden", !current);
  $("empty").classList.toggle("hidden", !!current || !leads.length);
  $("pick").classList.toggle("hidden", leads.length > 0);
  if (!current) return;
  $("leadName").textContent = current.name;
  const fx = leadFacts(current);
  $("leadAsk").textContent = fx.ask ? "Ask for " + fx.ask : "";
  $("leadLine").textContent = phoneShown(current.phone) + (fx.place ? " \\u00b7 " + fx.place : "") + " \\u00b7 " + q.filter((l) => l !== current).length + " after this";
  $("leadWhy").textContent = fx.why || "";
  $("leadExtra").innerHTML = Object.entries(current.extra).map(([k, v]) => "<tr><th>" + esc(k) + "</th><td>" + esc(v) + "</td></tr>").join("");
  $("dial").href = telHref(current.phone);
  $("dial").textContent = "Dial " + phoneShown(current.phone);
  showAfter(open && open.key === current.key ? open : null);
}

function showAfter(e) {
  $("after").classList.toggle("hidden", !e);
  document.querySelectorAll("#owner button").forEach((b) => b.classList.toggle("on", !!e && e.stage === b.dataset.stage));
  if (!e) return;
  if (document.activeElement !== $("words")) $("words").value = e.words ?? "";
  if (document.activeElement !== $("amount")) $("amount").value = e.amount ?? "";
  $("amountRead").textContent = e.amount ? "read as $" + Number(e.amount).toLocaleString("en-US") : "";
  $("named").classList.toggle("on", namedOn(e));
  const sent = !!textedOn(readLog(), e);
  $("textLink").classList.toggle("hidden", sent);
  $("texted").classList.toggle("hidden", !sent);
  if (document.activeElement !== $("cell")) $("cell").value = e.cell ?? "";
  showTextTarget(document.activeElement === $("cell") ? $("cell").value : (e.cell ?? ""));
  const chips = (id, list, field) => { $(id).innerHTML = list.map((x) => '<button data-field="' + field + '" data-value="' + esc(x) + '"' + (e[field] === x ? ' class="on"' : "") + ">" + esc(x) + "</button>").join(""); };
  chips("reasons", REASONS, "reason");
  chips("tools", CARD_TOOLS, "cardTool");
  $("callbacks").innerHTML = callbackChoices().map(([l, v]) => '<button data-callback="' + v + '" data-label="' + l + '"' + (e.callbackLabel === l ? ' class="on"' : "") + ">" + l + "</button>").join("");
}

/** A stage tapped: logged at once. No owner: on to the next number. The owner: the call stays open to fill in. */
function showTextTarget(cellTyped) {
  const t = textTarget(cellTyped, current.phone);
  $("textLink").href = t.href;
  $("textWhich").textContent = "Texting " + t.which + ".";
}
const saveCell = () => { const v = $("cell").value; if (openId) change((l) => { const x = l.find((y) => y.id === openId); if (x) { if (v.trim()) x.cell = v.trim(); else delete x.cell; } }); };
$("cell").addEventListener("input", () => { if (current) showTextTarget($("cell").value); });
$("cell").addEventListener("change", saveCell);
$("cell").addEventListener("blur", saveCell);

function logStage(stage) {
  if (!current || failed) return;
  const s = STAGES.find((x) => x.id === stage);
  const log = readLog();
  const open = findOpen(log);
  let ok;
  if (open) {
    // the open call is changed in place: a further stage, or "not the owner after all"
    ok = change((l) => { const e = l.find((x) => x.id === openId); if (e) e.stage = stage; });
    if (!s.owner) { openId = null; if (ok) moveOn(s.label + ": " + current.name, null); return; }
  } else {
    const e = entry(current, stage, new Date(), { opener: opener() });
    ok = change((l) => l.push(e));
    if (!ok) return;
    pinned = null;
    if (!s.owner) { moveOn(s.label + ": " + current.name, e.id, stage === "gatekeeper"); return; }
    openId = e.id;
  }
  render();
}

/** On to the next lead: it is pinned on screen and dialled, unless a write failed. */
function moveOn(msg, id, gatekeeper = false) {
  openId = null; pinned = null;
  render();
  // "he is in at 2": one tap on the notice sets the callback on the call just logged
  const chips = gatekeeper ? '<div class="chips">' + callbackChoices().map(([l, v]) => '<button data-gkcb="' + v + '" data-label="' + l + '" data-id="' + esc(id) + '">Owner in: ' + l + "</button>").join("") + "</div>" : "";
  if (id) { undoable = { id, until: Date.now() + (gatekeeper ? 8000 : 5000) }; toast(msg, true, chips, gatekeeper ? 8000 : 5000); } else if (msg) toast(msg, false);
  if (current && !failed && telHref(current.phone)) { pinned = current.key; location.href = telHref(current.phone); }
}

function next() { if (failed) return; saveWords(); moveOn("", null); }

/** Only the last call, only while its notice shows; the lead the phone is calling stays on screen. */
function undoLast() {
  if (!undoable || Date.now() > undoable.until) return;
  const id = undoable.id;
  undoable = null;
  const undone = readLog().find((e) => e.id === id);
  change((l) => { const i = l.findIndex((e) => e.id === id); if (i >= 0) l.splice(i, 1); });
  $("toast").classList.add("hidden");
  // only a dial that was sent is named: with nothing dialled, the lead taken back is simply back on the list
  const dialling = pinned ? leads.find((l) => l.key === pinned) : null;
  render();
  if (undone && undone.kind === "step") { render(); toast("Undone: " + undone.name + "'s answer.", false); return; }
  toast("Undone: " + (undone ? undone.name : "that call") + " is back on the list." + (dialling ? " The phone was sent to " + dialling.name + "; that call is still to log." : ""), false);
}

function setField(field, value) {
  if (!openId) return;
  change((l) => { const e = l.find((x) => x.id === openId); if (e) e[field] = e[field] === value ? undefined : value; });
  render();
}

/** The callback times on offer: "Today 2pm" only before 2pm, so a label never names a time it does not set. */
const callbackChoices = () => [["In 1 hour", "1"], ...(new Date().getHours() < 14 ? [["Today 2pm", "d14"]] : []), ["Tomorrow 9am", "t9"], ["Tomorrow 2pm", "t14"]];
function callbackTime(v) {
  const d = new Date();
  if (v === "1") d.setHours(d.getHours() + 1);
  else if (v === "d14") d.setHours(14, 0, 0, 0);
  else { d.setDate(d.getDate() + 1); d.setHours(v === "t9" ? 9 : 14, 0, 0, 0); }
  return d;
}
function setCallback(v, label, id = openId) {
  if (!id) return;
  const d = callbackTime(v);
  change((l) => {
    const e = l.find((x) => x.id === id);
    if (!e) return;
    const same = e.callbackLabel === label;
    e.callback = same ? undefined : d.toISOString();
    e.callbackLabel = same ? undefined : label;
  });
  render();
}

function exportLog() {
  const blob = new Blob([toCsv(readLog(), leads, readCleared())], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "call-log-" + today() + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  exportedAt = Date.now();
  $("archive").disabled = false;
  if (failed && !unreadable) { failed = false; wasFull = true; $("banner").classList.add("hidden"); toast("Exported. Now clear the old rings (the button below) to make room, then dial on.", false); }
}

/**
 * After an export only: every ring older than 30 days leaves the browser, and what it decided is folded
 * into the clearing kept beside the log, so who comes next and every count stay the same. Owner calls
 * and after-call answers stay whole.
 */
let exportedAt = 0;
let wasFull = false;      // a write was refused before the last export: a clearing must make room
const BANNER_NO_ROOM = "Clearing made no room: what is left is owner calls and answers, kept whole. Dial no further in this browser; the export you saved holds every call.";
function archiveOld() {
  if (!exportedAt) { toast("Export the log first: the export is where the cleared rings are kept.", false); return; }
  const st = readStore();
  if (unreadable) return;
  const { keep, cleared, dropped } = archive(st.log, st.cleared, new Date(), 30);
  // a full store that the clearing cannot shrink stays stopped: the next call would be refused and lost
  if (!dropped && wasFull) { failed = true; banner(BANNER_NO_ROOM); return; }
  // one write, the smaller log and its clearing together: it fits where the bigger log was
  if (!writeStore({ log: keep, cleared })) { banner("This browser refused to save the clearing, so the old rings are still here. The export you saved holds every call."); return; }
  failed = false; wasFull = false; $("banner").classList.add("hidden");
  toast(dropped ? dropped + " rings older than 30 days cleared from this browser. Each is in the export you saved before this clearing: keep that file. Who comes next and every count stay the same." : "No rings older than 30 days to clear.", false, "", 8000);
  render();
}

function importLog(text) {
  try {
    const { log: add, cleared, unread } = readExport(text);
    const st = readStore();
    if (unreadable) return;
    const both = mergeCleared(st.cleared, cleared);
    // rings the clearing already counts are not stored again: they would only take room
    const kept = keptBy(merge(st.log, add), both);
    const had = new Set(st.log.map((e) => e.id)), keptIds = new Set(kept.map((e) => e.id));
    const added = kept.filter((e) => !had.has(e.id)).length;
    const already = add.filter((e) => had.has(e.id)).length;
    const counted = add.filter((e) => !had.has(e.id) && !keptIds.has(e.id)).length;
    if (!writeStore({ log: kept, cleared: both })) { banner("This browser refused to keep the imported log, so nothing was added. Export the log now (E), then clear the old rings."); return; }
    toast(added + " calls added from the export; " + already + " were already here" + (counted ? "; " + counted + " older rings are counted in the clearing, not stored one by one" : "") + "." +
      (unread ? " Its clearing summary did not read, so leads it had closed may come up again: import the export saved the evening before." : ""), false, "", unread ? 12000 : 5000);
    render();
  } catch (e) { toast(e.message, false); }
}

// ---- after the call: the due card, and one tap per answer
const phoneOf = (key) => (leads.find((l) => l.key === key) || {}).phone || key;
/** The texted step logged on the open owner call, if any: one per call. */
function textedOn(log, call) { return log.find((x) => x.kind === "step" && x.step === "texted" && x.key === call.key && x.at >= call.at) || null; }
/**
 * The tap that opens Messages logs "texted" for the open owner call, once. The text is copied too: on a
 * computer with no app for sms: links nothing opens, and it can be pasted into a text to him.
 */
function logTexted() {
  if (!openId || failed) return false;
  const log = readLog();
  const call = findOpen(log);
  if (!call) return false;
  if (textedOn(log, call)) return true;
  if (!change((l) => l.push(stepEntry(call, "texted", "yes", new Date())))) return false;
  render();
  const say = (copied) => toast("Logged as texted to " + call.name + "." + (copied ? " The text is copied too, to paste if Messages did not open." : "") + " Not sent? Take it back.", false, "", 8000);
  try { navigator.clipboard.writeText(MONEY_TEXT).then(() => say(true), () => say(false)); } catch { say(false); }
  return true;
}
function takeBackTexted() {
  const log = readLog();
  const call = findOpen(log);
  const had = call && textedOn(log, call);
  if (had) change((l) => { const i = l.findIndex((x) => x.id === had.id); if (i >= 0) l.splice(i, 1); });
  render();
}

function renderDue(log) {
  const d = today();
  const rows = dueBy(log, d);
  const cbs = leads.length ? callbacksBy(leads, log, d, readCleared()) : [];
  const box = $("due");
  box.classList.toggle("hidden", !rows.length && !cbs.length);
  if (!rows.length && !cbs.length) return;
  const first = rows[0];
  $("dueHead").textContent = "Due today: " + (rows.length + cbs.length) + (first ? " \\u00b7 first: " + first.name + ". " + stepOf(first.step).ask : "");
  const no = (st) => (st === "sent" || st === "money" ? "Couldn't reach him, tomorrow" : "Not yet, tomorrow");
  $("dueRows").innerHTML = rows.map((r) => {
    const s = stepOf(r.step);
    const when = r.late > 0 ? r.late + (r.late === 1 ? " day late" : " days late") : "due today";
    const tel = telHref(phoneOf(r.key));
    return '<div class="due" data-key="' + esc(r.key) + '" data-step="' + r.step + '">' +
      (tel ? '<a href="' + tel + '">' + esc(r.name) + "</a>" : "<b>" + esc(r.name) + "</b>") + ' <span class="mute">\\u00b7 ' + esc(s.label) + " \\u00b7 " + when + "</span>" +
      "<div>" + esc(s.ask) + "</div>" +
      (r.step === "live" ? '<div class="mute">' + (r.pastDeadline ? '<span class="drop">' + GOLIVE_DEADLINE_DAYS + " days have passed since the card was logged: past the go-live deadline, it is never charged.</span>" : "Never charged " + GOLIVE_DEADLINE_DAYS + " days after checkout: " + r.deadline + " if he checked out the day the card was logged, earlier if before.") + "</div>" : "") +
      '<input class="dueIn" placeholder="' + esc((s.hint ? s.hint + (s.needsWho ? " (a yes needs it)" : "") + "; " : "") + "his words, if no") + '">' +
      '<div class="grid3"><button data-due="yes">Yes</button><button data-due="no">No</button><button data-due="later">' + no(r.step) + "</button></div></div>";
  }).join("") + cbs.map((c) => {
    const fx = leadFacts(c.lead);
    const t = new Date(c.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    const tel = telHref(c.lead.phone);
    return '<div class="due">' + (tel ? '<a href="' + tel + '">' + esc(c.lead.name) + "</a>" : "<b>" + esc(c.lead.name) + "</b>") + ' <span class="mute">\\u00b7 callback ' + t +
      (c.gatekeeper ? " (not the owner on the first call" + (fx.ask ? "; ask for " + esc(fx.ask) : "") + ")" : "") + "</span><div class=mute>It comes up first in the dialling at its time.</div></div>";
  }).join("");
}

function answerDue(row, result) {
  if (!row || failed) return;
  const key = row.dataset.key, s = stepOf(row.dataset.step);
  const input = row.querySelector("input");
  const v = input.value.trim();
  if (result === "yes" && s.needsWho && !v) { toast("A yes counts only with a name: who, as he said it.", false); input.focus(); return; }
  const extra = result === "yes" ? (v ? { [s.needsWho ? "who" : s.field || "words"]: v } : {}) : result === "no" && v ? { words: v } : {};
  const o = owners(readLog()).find((x) => x.key === key);
  const e = stepEntry({ key, name: o ? o.name : key }, s.id, result, new Date(), extra);
  if (!change((l) => l.push(e))) return;
  undoable = { id: e.id, until: Date.now() + 5000 };
  render();
  toast(s.label + ": " + (result === "later" ? "asked again tomorrow" : result) + ", " + e.name, true);
}

// folded for the rest of the day once Hagen folds it, so the dialling stays on top
const FOLD_KEY = "hubricon.calllog.duefolded";
try { if (localStorage.getItem(FOLD_KEY) === today()) $("dueBox").open = false; } catch {}
$("dueBox").addEventListener("toggle", () => { try { localStorage.setItem(FOLD_KEY, $("dueBox").open ? "" : today()); } catch {} });

// ---- the evening view: the PMF line, then the calls, Today or All
let scope = "today";
function pmfHtml(p, log) {
  let group = "";
  const rows = p.steps.map((s) => (s.group !== group ? '<tr class="group"><td colspan=2>' + (group = s.group) + "</td></tr>" : "") +
    "<tr><td>" + s.label + "</td><td class=n>" + s.n + "</td></tr>").join("");
  const dueNow = dueBy(log, today()).length;
  return "<h2>Renewed past month one: " + p.renewed + " of " + p.bar + "</h2>" +
    "<p class=mute>The bar: " + p.bar + " owners renewed past their first month at full price. Owners at each step, counted from what was tapped here; Stripe holds the charges.</p>" +
    "<table><tr><th>Owners</th><th class=n></th></tr>" + rows + "</table>" +
    "<p>" + p.open + " owners with a next step" + (dueNow ? ", " + dueNow + " due today" : "") + (p.notReached ? "; " + p.notReached + " ended as not reached" : "") + ".</p>";
}

function callsHtml(f, title) {
  const rows = f.steps.map((s) => "<tr" + (f.drop && f.drop.id === s.id ? ' class="drop"' : "") + "><td>" + s.label + "</td><td class=n>" + s.n + "</td><td class=n>" + (s.rate == null ? "" : s.rate + "%") + "</td></tr>").join("");
  const p = f.pivot;
  return "<h3>" + title + "</h3>" +
    "<p>" + f.dials + " dials; " + f.reached_dials + " reached an owner (" + (f.answer_rate ?? 0) + "%). Counted below per owner: an owner called twice is one owner, at the furthest the calls got.</p>" +
    "<table><tr><th>Owner step</th><th class=n>Owners</th><th class=n>Of the step before</th></tr>" + rows + "</table>" +
    (f.drop ? '<p class="drop">The biggest drop: ' + f.drop.label + " (" + f.drop.rate + "% of the step before).</p>" : "<p class=mute>The biggest drop is named from " + DROP_MIN_OWNERS + " owners reached on.</p>") +
    "<p>Named an amount or a person: " + f.named.n + " of the " + f.named.of + " owners who heard an opener" + (f.named.rate == null ? "" : " (" + f.named.rate + "%)") + ".</p>" +
    (p ? "<p><b>The pivot counter.</b> " + (p.done
      ? "The first 100 owners reached are in: " + p.named_over_2000 + " named more than $2,000 owed. The bar is " + p.bar + ", so: <b>" + p.verdict + "</b> (MONEY.md: under 20, the list moves from residential to commercial work that week)."
      : p.reached + " of the first " + p.of + " owners reached; " + p.named_over_2000 + " of them named more than $2,000 owed. At 100, under " + p.bar + " moves the list (MONEY.md).") +
      " Only opener A asks what is owed: " + p.asked_a + " of these " + p.reached + " owners heard it. An owner who hung up first, or heard B or C, was never asked, so this count runs low while the openers rotate.</p>" : "");
}

function moreHtml(f) {
  const op = f.openers.map((o) => "<tr><td>" + o.opener + "</td><td class=n>" + o.heard + "</td><td class=n>" + o.named + "</td><td class=n>" + (o.rate == null ? "" : o.rate + "%" + (o.enough ? "" : " <span class=mute>(too few to judge)</span>")) + "</td></tr>").join("");
  const tally = (xs) => xs.length ? xs.map((x) => "<tr><td>" + esc(x.k) + "</td><td class=n>" + x.n + "</td></tr>").join("") : "<tr><td class=mute>None logged</td></tr>";
  const hours = f.byHour.map((h) => "<tr><td>" + h.hour + ":00</td><td class=n>" + h.dials + "</td><td class=n>" + h.reached + "</td><td class=n>" + h.rate + "%</td></tr>").join("");
  const said = f.words.slice(0, 40).map((w) => "<li><b>" + esc(w.name) + "</b> <span class=mute>(" + esc(w.stage) + ")</span>: \\u201c" + esc(w.words) + "\\u201d</li>").join("");
  return "<details><summary>Openers, reasons for no, card tools, hours and the owners' words</summary>" +
    "<h3>Openers</h3><p class=mute>Each owner counts once, under the opener first heard. Kept if at least 1 in 3 of the owners who hear it name an amount or a person (docs/offer/MONEY.md: a pass mark set before any call, an inference). A rate is judged from " + OPENER_MIN + " owners on (the first-customers agent's proposal, an inference).</p>" +
    "<table><tr><th>Opener</th><th class=n>Owners who heard it</th><th class=n>Named</th><th class=n>Rate</th></tr>" + op + "</table>" +
    "<h3>Reasons for no</h3><table>" + tally(f.reasons) + "</table>" +
    "<h3>Takes cards with</h3><table>" + tally(f.cards) + "</table>" +
    "<h3>Calls that reached an owner, by hour</h3><table><tr><th>Hour</th><th class=n>Dials</th><th class=n>Reached an owner</th><th class=n>Rate</th></tr>" + hours + "</table>" +
    "<h3>The owners' words</h3>" + (said ? "<ul>" + said + "</ul>" : "<p class=mute>None logged</p>") + "</details>";
}

function renderFunnel(log) {
  const cleared = readCleared();
  const oldest = dialsOf(log).reduce((m, e) => (!m || (e.day || "") < m ? e.day : m), cleared?.first || "");
  const f = scope === "today" ? funnel(log, { from: today() }) : funnel(log, { cleared });
  const title = scope === "today" ? "Calls today" : "Every call" + (oldest ? ", since " + oldest : "");
  $("funnel").innerHTML = pmfHtml(pmf(log), log) +
    '<div class="switch"><button data-scope="today"' + (scope === "today" ? ' class="on"' : "") + '>Today</button><button data-scope="all"' + (scope === "all" ? ' class="on"' : "") + ">All</button></div>" +
    callsHtml(f, title) + moreHtml(f);
}

function showFunnel() {
  const el = $("funnel");
  const on = el.classList.toggle("hidden") === false;
  if (on) { renderFunnel(readLog()); el.scrollIntoView(); }
}

document.addEventListener("click", (ev) => {
  // the link opens Messages itself; the same tap logs it (nothing opens while a write has failed)
  if (ev.target.closest("#textLink")) { if (!logTexted()) ev.preventDefault(); return; }
  const b = ev.target.closest("button");
  if (!b) return;
  // a clicked button never keeps the focus: Space or Enter later must not press it again
  b.blur();
  if (b.dataset.stage) logStage(b.dataset.stage);
  else if (b.dataset.opener) { try { localStorage.setItem(OPENER_KEY + "." + today(), b.dataset.opener); } catch {} renderOpener(); }
  else if (b.dataset.field) setField(b.dataset.field, b.dataset.value);
  else if (b.dataset.callback) setCallback(b.dataset.callback, b.dataset.label);
  else if (b.dataset.gkcb) { setCallback(b.dataset.gkcb, b.dataset.label, b.dataset.id); undoable = null; $("toast").classList.add("hidden"); toast("Callback set: " + b.dataset.label + ". It comes up then.", false); }
  else if (b.dataset.due) answerDue(b.closest(".due"), b.dataset.due);
  else if (b.dataset.scope) { scope = b.dataset.scope; renderFunnel(readLog()); }
  else if (b.id === "texted") takeBackTexted();
  else if (b.id === "named") toggleNamed();
  else if (b.id === "next") next();
  else if (b.id === "showFunnel") showFunnel();
  else if (b.id === "export") exportLog();
  else if (b.id === "archive") archiveOld();
});
function toggleNamed() { if (!openId) return; change((l) => { const e = l.find((x) => x.id === openId); if (e) e.named = namedOn(e) && !e.amount ? undefined : true; }); render(); }
// the owner's words are written a moment after typing stops, and on leaving the box, never on every key
let wordsTimer = null;
const saveWords = () => { clearTimeout(wordsTimer); const v = $("words").value; if (openId) change((l) => { const x = l.find((y) => y.id === openId); if (x) x.words = v; }); };
$("words").addEventListener("input", () => { clearTimeout(wordsTimer); wordsTimer = setTimeout(saveWords, 400); });
$("words").addEventListener("blur", saveWords);
$("amount").addEventListener("input", (e) => {
  if (!openId) return;
  const v = parseAmount(e.target.value);
  change((l) => { const x = l.find((y) => y.id === openId); if (x) x.amount = v; });
  $("amountRead").textContent = v ? "read as $" + v.toLocaleString("en-US") : (e.target.value ? "not read as an amount" : "");
  $("named").classList.toggle("on", !!v || findOpen(readLog())?.named === true);
});
$("file").addEventListener("change", (e) => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => loadList(r.result, f.name, true); r.readAsText(f); });
$("importFile").addEventListener("change", (e) => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => importLog(r.result); r.readAsText(f); });
document.addEventListener("keydown", (e) => {
  if (e.target.matches?.("textarea, input")) { if (e.key === "Escape") e.target.blur(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  // with an owner call open, Space and Enter do nothing: they never log a second call or press a focused button
  if ((k === " " || k === "enter") && openId) { e.preventDefault(); return; }
  const map = { " ": "no_answer", g: "gatekeeper", b: "bad_number", 1: "reached", 2: "heard", 3: "opened", 4: "card" };
  if (map[k]) { e.preventDefault(); logStage(map[k]); }
  else if (k === "m" && openId) toggleNamed();
  else if (k === "t" && openId) { const href = $("textLink").href; if (logTexted()) location.href = href; }
  else if (k === "n" && openId) next();
  else if (k === "w" && openId) { e.preventDefault(); $("words").focus(); }
  else if (k === "z") undoLast();
  else if (k === "f") showFunnel();
  else if (k === "e") exportLog();
});

// the newer of the two: a list picked on the page, or the list built into it by npm run call-log
let picked = null, pickedAt = "", pickedName = "";
try { picked = localStorage.getItem(LIST_KEY); pickedAt = localStorage.getItem(LIST_KEY + ".at") ?? ""; pickedName = localStorage.getItem(NAME_KEY) ?? ""; } catch {}
if (picked && (!EMBEDDED || pickedAt > BUILT_AT)) loadList(picked, pickedName, false, "picked here");
else if (EMBEDDED) loadList(EMBEDDED, EMBEDDED_NAME, false);
else render();
</script>
</body>
</html>
`;
}
