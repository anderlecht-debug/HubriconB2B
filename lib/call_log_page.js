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
 *   - a write the browser refuses puts up a red banner that stays, and stops the dialling, until
 *     the log is exported;
 *   - undo takes back only the last call, only while its 5-second notice shows, and never moves the
 *     screen off the lead the phone is calling.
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
  .chips button { min-height:40px; padding:8px 10px; font-size:14px; }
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
  <section class="card" id="opener">
    <b>Opener today: <span id="openerKey"></span></b> <span class="mute">(tap to change)</span>
    <div class="chips" id="openerChips"></div>
    <div id="openerText"></div>
  </section>

  <section class="card hidden" id="now">
    <p class="lead" id="leadName"></p>
    <div class="mute" id="leadLine"></div>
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
      <div class="chips"><button id="named">Named an amount or a person <kbd>M</kbd></button></div>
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
      <button id="archive" disabled style="grid-column:1 / -1">After exporting: clear calls older than 30 days</button>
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
const LOG_KEY = "hubricon.calllog.v2", LIST_KEY = "hubricon.calllog.list", NAME_KEY = "hubricon.calllog.listname", OPENER_KEY = "hubricon.calllog.opener";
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

// ---- storage: every write re-reads the log first and changes one call, so two tabs never clobber
// a log that cannot be read is never written over: the banner shows and every write is refused
let unreadable = false;
function readLog() {
  try { const v = JSON.parse(localStorage.getItem(LOG_KEY) ?? "[]"); if (Array.isArray(v)) return v; throw new Error("not a list"); }
  catch { unreadable = true; failed = true; $("banner").textContent = "The log in this browser cannot be read, so nothing is written over it. Export nothing; ask for help before dialling on."; $("banner").classList.remove("hidden"); return []; }
}
function writeLog(log) {
  if (unreadable) return false;
  try { localStorage.setItem(LOG_KEY, JSON.stringify(log)); return true; }
  catch { failed = true; $("banner").classList.remove("hidden"); return false; }
}
function change(fn) { const log = readLog(); if (unreadable) return false; fn(log); return writeLog(log); }
const findOpen = (log) => log.find((e) => e.id === openId) ?? null;
window.addEventListener("storage", (e) => { if (e.key === LOG_KEY) render(); });

function toast(msg, withUndo) {
  const t = $("toast");
  t.innerHTML = esc(msg) + (withUndo ? ' <button id="undo" style="min-height:0;padding:4px 8px;margin-left:8px">Undo <kbd>Z</kbd></button>' : "");
  t.classList.remove("hidden");
  if (withUndo) $("undo").onclick = undoLast;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.add("hidden"); undoable = null; }, 5000);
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
  $("today").textContent = today() + " \\u00b7 " + log.filter((e) => e.day === today()).length + " dials today";
  renderOpener();
  const q = queue(leads, log, new Date());
  const open = findOpen(log);
  // an owner call being filled in, then the lead the phone was sent to, stay on screen until logged
  current = (open && leads.find((l) => l.key === open.key)) || (pinned && leads.find((l) => l.key === pinned)) || q[0] || null;
  $("now").classList.toggle("hidden", !current);
  $("empty").classList.toggle("hidden", !!current || !leads.length);
  $("pick").classList.toggle("hidden", leads.length > 0);
  if (!current) return;
  $("leadName").textContent = current.name;
  const first = Object.entries(current.extra)[0];
  $("leadLine").textContent = phoneShown(current.phone) + (first ? " \\u00b7 " + first[1] : "") + " \\u00b7 " + q.filter((l) => l !== current).length + " after this";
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
  const chips = (id, list, field) => { $(id).innerHTML = list.map((x) => '<button data-field="' + field + '" data-value="' + esc(x) + '"' + (e[field] === x ? ' class="on"' : "") + ">" + esc(x) + "</button>").join(""); };
  chips("reasons", REASONS, "reason");
  chips("tools", CARD_TOOLS, "cardTool");
  $("callbacks").innerHTML = [["In 1 hour", "1"], ["Tomorrow 9am", "t9"], ["Tomorrow 2pm", "t14"]].map(([l, v]) => '<button data-callback="' + v + '" data-label="' + l + '"' + (e.callbackLabel === l ? ' class="on"' : "") + ">" + l + "</button>").join("");
}

/** A stage tapped: logged at once. No owner: on to the next number. The owner: the call stays open to fill in. */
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
    if (!s.owner) { moveOn(s.label + ": " + current.name, e.id); return; }
    openId = e.id;
  }
  render();
}

/** On to the next lead: it is pinned on screen and dialled, unless a write failed. */
function moveOn(msg, id) {
  openId = null; pinned = null;
  render();
  if (id) { undoable = { id, until: Date.now() + 5000 }; toast(msg, true); } else if (msg) toast(msg, false);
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
  toast("Undone: " + (undone ? undone.name : "that call") + " is back on the list." + (dialling ? " The phone was sent to " + dialling.name + "; that call is still to log." : ""), false);
}

function setField(field, value) {
  if (!openId) return;
  change((l) => { const e = l.find((x) => x.id === openId); if (e) e[field] = e[field] === value ? undefined : value; });
  render();
}

function setCallback(v, label) {
  if (!openId) return;
  const d = new Date();
  if (v === "1") d.setHours(d.getHours() + 1);
  else { d.setDate(d.getDate() + 1); d.setHours(v === "t9" ? 9 : 14, 0, 0, 0); }
  change((l) => {
    const e = l.find((x) => x.id === openId);
    if (!e) return;
    const same = e.callbackLabel === label;
    e.callback = same ? undefined : d.toISOString();
    e.callbackLabel = same ? undefined : label;
  });
  render();
}

function exportLog() {
  const blob = new Blob([toCsv(readLog(), leads)], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "call-log-" + today() + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  exportedAt = Date.now();
  $("archive").disabled = false;
  if (failed && !unreadable) { failed = false; $("banner").classList.add("hidden"); toast("Exported. Now clear the calls older than 30 days (the button below) to make room, then dial on.", false); }
}

/** After an export only: the calls older than 30 days leave the browser, keeping every call that decides who comes next. */
let exportedAt = 0;
function archiveOld() {
  if (!exportedAt) { toast("Export the log first: the export is where the cleared calls are kept.", false); return; }
  const before = readLog();
  const { keep, dropped } = archive(before, new Date(), 30);
  // a write the browser refused before may fit now: the smaller log is written straight in
  try { localStorage.setItem(LOG_KEY, JSON.stringify(keep)); failed = false; $("banner").classList.add("hidden"); }
  catch { failed = true; $("banner").classList.remove("hidden"); return; }
  toast(dropped ? dropped + " calls older than 30 days cleared from this browser; they are in the export." : "Nothing older than 30 days to clear.", false);
  render();
}

function importLog(text) {
  try {
    const add = fromCsv(text);
    const before = readLog().length;
    const ok = change((l) => { const m = merge(l, add); l.length = 0; l.push(...m); });
    if (ok) toast((readLog().length - before) + " calls added from the export; " + (add.length - (readLog().length - before)) + " were already here.", false);
    render();
  } catch (e) { toast(e.message, false); }
}

function funnelHtml(f, title) {
  const rows = f.steps.map((s) => "<tr" + (f.drop && f.drop.id === s.id ? ' class="drop"' : "") + "><td>" + s.label + "</td><td class=n>" + s.n + "</td><td class=n>" + (s.rate == null ? "" : s.rate + "%") + "</td></tr>").join("");
  const op = f.openers.map((o) => "<tr><td>" + o.opener + "</td><td class=n>" + o.heard + "</td><td class=n>" + o.named + "</td><td class=n>" + (o.rate == null ? "" : o.rate + "%" + (o.enough ? "" : " <span class=mute>(too few to judge)</span>")) + "</td></tr>").join("");
  const tally = (xs) => xs.length ? xs.map((x) => "<tr><td>" + esc(x.k) + "</td><td class=n>" + x.n + "</td></tr>").join("") : "<tr><td class=mute>None logged</td></tr>";
  const hours = f.byHour.map((h) => "<tr><td>" + h.hour + ":00</td><td class=n>" + h.dials + "</td><td class=n>" + h.reached + "</td><td class=n>" + h.rate + "%</td></tr>").join("");
  const said = f.words.slice(0, 40).map((w) => "<li><b>" + esc(w.name) + "</b> <span class=mute>(" + esc(w.stage) + ")</span>: \\u201c" + esc(w.words) + "\\u201d</li>").join("");
  const p = f.pivot;
  return "<h2>" + title + "</h2>" +
    "<p>" + f.dials + " dials; " + f.reached_dials + " reached an owner (" + (f.answer_rate ?? 0) + "%). Counted below per owner: an owner called twice is one owner, at the furthest the calls got.</p>" +
    "<table><tr><th>Owner step</th><th class=n>Owners</th><th class=n>Of the step before</th></tr>" + rows + "</table>" +
    (f.drop ? '<p class="drop">The biggest drop: ' + f.drop.label + " (" + f.drop.rate + "% of the step before).</p>" : "<p class=mute>The biggest drop is named from " + DROP_MIN_OWNERS + " owners reached on.</p>") +
    "<p>Named an amount or a person: " + f.named.n + " of the " + f.named.of + " owners who heard an opener" + (f.named.rate == null ? "" : " (" + f.named.rate + "%)") + ".</p>" +
    "<h3>Openers</h3><p class=mute>Each owner counts once, under the opener first heard. Kept if at least 1 in 3 of the owners who hear it name an amount or a person (docs/offer/MONEY.md: a pass mark set before any call, an inference). A rate is judged from " + OPENER_MIN + " owners on (the first-customers agent's proposal, an inference).</p>" +
    "<table><tr><th>Opener</th><th class=n>Owners who heard it</th><th class=n>Named</th><th class=n>Rate</th></tr>" + op + "</table>" +
    (p ? "<h3>The pivot counter</h3><p>" + (p.done
      ? "The first 100 owners reached are in: " + p.named_over_2000 + " named more than $2,000 owed. The bar is " + p.bar + ", so: <b>" + p.verdict + "</b> (MONEY.md: under 20, the list moves from residential to commercial work that week)."
      : p.reached + " of the first " + p.of + " owners reached; " + p.named_over_2000 + " of them named more than $2,000 owed. At 100, under " + p.bar + " moves the list (MONEY.md).") +
      " Only opener A asks what is owed: " + p.asked_a + " of these " + p.reached + " owners heard it. An owner who hung up first, or heard B or C, was never asked, so this count runs low while the openers rotate.</p>" : "") +
    "<h3>Reasons for no</h3><table>" + tally(f.reasons) + "</table>" +
    "<h3>Takes cards with</h3><table>" + tally(f.cards) + "</table>" +
    "<h3>Calls that reached an owner, by hour</h3><table><tr><th>Hour</th><th class=n>Dials</th><th class=n>Reached an owner</th><th class=n>Rate</th></tr>" + hours + "</table>" +
    "<h3>The owners' words</h3>" + (said ? "<ul>" + said + "</ul>" : "<p class=mute>None logged</p>");
}

function showFunnel() {
  const el = $("funnel");
  const on = el.classList.toggle("hidden") === false;
  if (on) { const log = readLog(); el.innerHTML = funnelHtml(funnel(log, { from: today() }), "Today") + "<hr>" + funnelHtml(funnel(log), "Every call logged"); el.scrollIntoView(); }
}

document.addEventListener("click", (ev) => {
  const b = ev.target.closest("button");
  if (!b) return;
  // a clicked button never keeps the focus: Space or Enter later must not press it again
  b.blur();
  if (b.dataset.stage) logStage(b.dataset.stage);
  else if (b.dataset.opener) { try { localStorage.setItem(OPENER_KEY + "." + today(), b.dataset.opener); } catch {} renderOpener(); }
  else if (b.dataset.field) setField(b.dataset.field, b.dataset.value);
  else if (b.dataset.callback) setCallback(b.dataset.callback, b.dataset.label);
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
