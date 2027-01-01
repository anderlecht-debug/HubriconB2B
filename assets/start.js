// /start: one page, four states. A booked call's own file link (/start?meet=<token>) and Stripe's way back land here;
// every other visit goes to /book (vercel.json).
//   A, arrive:     on a call's link, "Said yes on the call? Start now." first; then the invoice export's drop box, with
//                  the four columns it reads named under it, and again beside any file it cannot read.
//   F, found:      the invoice export, read here (lib/found.js): what was read, their accounts as a tree, and
//                  "Continue to checkout". No dollar figure is put on the file.
//   C, card saved: back from Stripe: one button into setup in the owner app, the export this browser read carried there.
//   D, not paid:   cancelled, open or expired: their reading and the button again, or where to go from here.
// C, and D with no reading kept, wear the booking page's look (assets/book.css, assets/paid.css), first paint included.
// The file is read in this browser through /lib/formats.js and /lib/start.js and kept only as read (its rows), never as dropped. Before
// payment the requests are the pay button, the payment check and the result's one note to /api/book: how many
// accounts and lines were read, so Hagen hears of a drop at once (with the call's token, as it came, so the counts
// land on that call's demo). None carries a file or a row. After payment the rows go to setup only through lib/carry.js, sent by
// the owner app when the owner presses "Set up Hubris".
import * as start from "/lib/start.js";
import { dropNotice, foundModel } from "/lib/found.js";
import { carryAgain, carryOf, carrySaid, carryWhen, KEPT, keptDo } from "/lib/carry.js";
// Their tree's code (lib/tree.js and lib/tree_data.js) loads once a file is dropped, never before the first screen:
// scripts/start-page.test.mjs holds the first screen to its budget.
let treeCode = null;
const loadTree = () => (treeCode ??= Promise.all([import("/lib/tree_data.js"), import("/lib/tree.js")]));
// what opens a file of any format waits for one too
const loadFormats = () => import("/lib/formats.js");
// the result's layout (/assets/found.css), asked for with the tree's code once a file is dropped: the first screen
// never carries it, and the result waits for it, so it never shows unlaid
let foundLook = null;
const loadFoundLook = () => (foundLook ??= new Promise((ok) => {
  const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "/assets/found.css" });
  link.onload = link.onerror = () => ok();
  document.head.append(link);
}));

const $ = (id) => document.getElementById(id);
const html = document.documentElement;
const params = new URLSearchParams(location.search);
const meetToken = params.get("meet");   // a call's own file link (lib/meet_token.js); dropNotice drops anything else
const adding = Boolean(meetToken) && params.get("add") === "file";   // the link sent before the call: only for adding the export
$("found-ways").hidden = adding; $("found-added").hidden = !adding;
const BANDS = ["arrive", "found", "paid", "not-paid", "stack", "objections"];
const KEY_SESSION = "hubricon_start_session";
const KEY_PAID = "hubricon_start_paid";
const DAY = 24 * 60 * 60 * 1000;
const ROUTE = "tree";        // every card page this page opens is a distributor's (lib/checkout.js)

let invoice = null;          // { name, parsed } the invoice export read here, kept only as read
let view = "arrive";
// Henderson Supply's made-up invoices, for a visitor with no file at hand: labelled, told to nobody, never paid for
const SAMPLE = "/samples/MADE-UP-henderson-invoice-lines.csv";
let sample = false;

// --------------------------------------------------------------- small pieces --
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readLS = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const dropLS = (k) => { try { localStorage.removeItem(k); } catch {} };
// A setup sitting (lib/sitting.js) is kept where the owner app looks for one (assets/owner-app.js), by this page and
// nothing else: no link carries one, so a link somebody sends seats nobody in their business.
const KEY_SITTING = "hubricon_sitting";
/** Did this browser open that card page itself? It kept the session when it went to Stripe; a session that only
 *  arrived in an address did not. Only its own card page's sitting is asked for, or kept. */
const ownCheckout = (id) => readLS(KEY_SESSION)?.id === id || (readLS(KEY_PAID)?.id === id && readLS(KEY_PAID)?.own === true);
/** True once the sitting is where the app will find it; false in a browser that keeps nothing (the emailed sign-in then). */
const seat = (sitting) => { try { localStorage.setItem(KEY_SITTING, sitting); return localStorage.getItem(KEY_SITTING) === sitting; } catch { return false; } };

/** The booking page's panel round the paid and not-paid screens (assets/book.css, assets/paid.css), and off again. */
const PANEL = ["site", "night", "x-page", "bk-page", "bk-drawer-page", "sp-back"];
const panelLook = (on) => { for (const c of PANEL) document.body.classList.toggle(c, on); };

/** Show the bands of one view; every other band is hidden. */
function show(name) {
  view = name;
  const on = {
    arrive: ["arrive"],
    found: ["found"],
    paid: ["paid"],
    "not-paid": ["not-paid", ...(invoice ? ["found"] : [])],
  }[name];
  // not paid and nothing read here: the panel says so by itself. With a reading, the page they left, as they left it
  const panel = name === "paid" || (name === "not-paid" && !invoice);
  if (!panel && !adding) on.push("stack", "objections");
  panelLook(panel);
  $("np-ask").hidden = !panel;
  for (const b of BANDS) $(b).hidden = !on.includes(b);
  html.classList.remove("returning");
  place();
  stackGo();
}

function setLine(id, text) {
  const el = $(id);
  el.textContent = text || "";
  el.hidden = !text;
}

// ---------------------------------------------------------------- the zone --
const drop = $("drop");
const dropInput = $("drop-file");
const dropState = $("drop-state");
const dropLabel = $("drop-label");
const ARRIVE_LABEL = dropLabel.textContent;

function zone(text, kind = "") {
  drop.classList.remove("loaded", "bad");
  if (kind) drop.classList.add(kind);
  dropState.innerHTML = kind === "bad" ? `<b>${esc(text[0])}</b>${text[1] ? `<br>${esc(text[1])}` : ""}` : esc(Array.isArray(text) ? text.join(" ") : text);
}

/** The drop zone sits on the first screen while it shows, else beside what was found. */
function place() {
  if (view === "paid") return;
  const first = !$("arrive").hidden;
  const slot = first ? "arrive-zone" : "found-side-zone";
  if (drop.parentElement.id !== slot) $(slot).prepend(drop);
  $("drop-choose").textContent = first ? "Choose file" : sample ? "Choose your own file" : "Choose another file";
  dropLabel.textContent = first ? ARRIVE_LABEL : sample ? "Now try your own invoice export" : "Drop a newer export here to read it instead.";
}

drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); took(e.dataTransfer.files); });
// A file let go anywhere on the page counts as a drop on the zone, so it never opens in the tab.
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => { if (!drop.contains(e.target)) { e.preventDefault(); took(e.dataTransfer.files); } });
dropInput.addEventListener("change", () => { took(dropInput.files); dropInput.value = ""; });

function took(list) {
  const picked = [...(list || [])];
  if (!picked.length || view === "paid") return;
  sample = false;
  readFiles(picked);
}

// No file at hand: the same reading, on the sample above
$("drop-sample").addEventListener("click", () => {
  const btn = $("drop-sample");
  btn.disabled = true;
  zone("Opening the sample file…");
  fetch(SAMPLE).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status))))).then((text) => {
    sample = true;
    return readFiles([new File([text], "henderson-supply-invoices.csv", { type: "text/csv" })]);
  }).catch(() => zone(["The sample file could not be opened.", "Reload the page and try again."], "bad")).finally(() => { btn.disabled = false; });
});

// ------------------------------------------------------------ reading files --
/** Read the dropped file here, in this browser. A newer export replaces the one before. */
async function readFiles(picked) {
  drop.setAttribute("aria-busy", "true");
  loadTree().catch(() => {});
  loadFoundLook();
  let bad = null, read = false;
  for (const file of picked) {
    zone(`Reading ${file.name}…`);
    let text, notes = [];
    try {
      // a workbook, JSON or XML becomes plain rows here, in this browser; a PDF or a bank download is refused below by name
      const opened = /\.(pdf|qfx|ofx|qbo)$/i.test(file.name) ? { text: "" } : await (await loadFormats()).readFile(await file.arrayBuffer());
      if (opened.ask) { bad = [opened.ask, start.COLUMNS_LINE]; continue; }
      ({ text, notes = [] } = opened);
    } catch { bad = [`${file.name} could not be opened.`, "Save it again as .csv and drop it here."]; continue; }
    const got = start.readExport(file.name, text);
    // a file it cannot read is asked for by the four columns, all four named
    if (got.error) { bad = got.ask ? [got.ask, start.COLUMNS_LINE] : [got.error, got.detail]; continue; }
    if (got.kind !== "invoice_lines") { bad = [start.INVOICES_ONLY, start.COLUMNS_LINE]; continue; }
    invoice = { name: file.name, parsed: got.parsed, notes };
    read = true;
  }
  drop.removeAttribute("aria-busy");
  if (!read) { if (bad) zone(bad, "bad"); return; }
  // the page changes in place to what Hubris found
  if (sample) zone("A CSV, one line per product sold. Read in this browser, like the sample.");
  else {
    const said = `Read: ${invoice.parsed.rows.length.toLocaleString("en-US")} invoice lines.`;
    // which sheets or lists were read and which were left, where the file held more than one
    zone(invoice.notes.length ? [said, invoice.notes.join(" ")] : said, "loaded");
  }
  await loadFoundLook();
  drawFound();
  show(view === "not-paid" ? "not-paid" : "found");
  $("found").scrollIntoView({ block: "start" });
  tellHagen();
}

// ------------------------------------------------------- what the invoices show --
let foundM = null, told = null;
function drawFound() {
  const f = invoice;
  const rows = f.parsed.rows;
  foundM = foundModel(rows, { file: f.name });
  // the sample says what it is wherever it shows
  $("found").classList.toggle("is-sample", sample);
  $("found-head").textContent = sample ? "Here's what a sample file holds." : foundM.headline;
  $("found-ribbon").hidden = !sample;
  // what was read
  const span = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  $("found-read").textContent = rows.length ? [f.name, `${rows.length.toLocaleString("en-US")} lines`, `${span(rows[0].when)} to ${span(rows.at(-1).when)}`, `${foundM.accounts} accounts`].join(" · ") : "";
  $("found-tree-k").textContent = sample ? "HENDERSON SUPPLY'S TREE, AN INVENTED EXAMPLE" : "YOUR TREE, FROM THIS FILE";
  $("found-tree-cap").textContent = sample ? "Each branch is one of Henderson Supply's accounts, with what it bought in the file's last 12 months."
    : "Each branch is one of your accounts, with what it bought from you in the file's last 12 months.";
  $("found-side-k").textContent = sample ? "NOW YOUR OWN FILE" : "WHAT HAPPENS WHEN YOU START";
  // their own tree, from this file, at the far level: shown once it is drawn, so it is never blank
  const fig = $("found-tree").closest("figure");
  fig.hidden = true;
  loadTree().then(([{ treeFrom }, { drawTapestry }]) => {
    if (invoice !== f) return;   // a newer file was dropped meanwhile
    const tree = treeFrom({ rows, setup: { business: sample ? "Henderson Supply" : "Your accounts" }, files: { invoices: f.name } });
    for (const x of tree.accounts) Object.assign(x, { state: "healthy", missed: 0 });   // who stopped or slowed is nothing we tell an owner (docs/foundation/COMPANY.md)
    const phone = innerWidth <= 640;
    $("found-tree").innerHTML = drawTapestry(tree, { level: "far", width: phone ? 390 : 1120, height: phone ? 500 : 640, phone,
      names: [], most: phone ? 4 : 8, flat: true, crest: false, bought: true, gap: phone ? 5 : 7, ground: phone ? 0.88 : 0.8 });
    fig.hidden = false;
  }).catch(() => {});
}
/** Hagen hears of the drop at once: the counts only, and the number only with the box ticked. */
function tellHagen() {
  if (sample) return;   // the sample is nobody's file: Hagen hears of real drops only
  const key = `${invoice.name}|${invoice.parsed.rows.length}`;
  if (told === key || !foundM) return;
  told = key;
  const body = dropNotice(foundM, { phone: $("drop-phone").value, okToText: $("drop-ok").checked, meet: meetToken });
  fetch("/api/book", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => {});
}
// A call is booked on /book: the result's second way forward leads there, for the sample and for a real file alike.
$("found-walk").addEventListener("click", () => { location.href = "/book"; });

// ------------------------------------------------------- keeping the reading --
// Written only when the visitor goes to the card page, so their reading is here when they come back (the line beside
// the button says so). Used for a day at most: a browser runs nothing while the page is closed, so a reading older
// than a day is deleted the next time this page opens (begin() calls recallReading), and the page and the privacy
// policy say exactly that. Kept as read (its rows), never as dropped. The store is opened in lib/carry.js, the one way
// this page and the owner app both open it.
const IDB = { key: KEPT.reading };
const idbDo = keptDo;
async function keepReading() {
  if (!invoice) return false;
  try {
    await idbDo("readwrite", (s) => s.put({ files: [{ kind: "invoice_lines", name: invoice.name, parsed: invoice.parsed }], route: ROUTE, saved_at: Date.now() }, IDB.key));
    return true;
  } catch { return false; }
}
async function recallReading() {
  try {
    const rec = await idbDo("readonly", (s) => s.get(IDB.key));
    if (!rec) return null;
    if (!(Date.now() - rec.saved_at < DAY)) { await forgetReading(); return null; }
    return rec;
  } catch { return null; }
}
async function forgetReading() { try { await idbDo("readwrite", (s) => s.delete(IDB.key)); } catch {} }

// The invoice export, carried into setup so it is dropped once (lib/carry.js). Written when the card is saved: the
// rows this page read, put back on their own lines as CSV, in place of the reading they came from. The owner app sends
// it when the owner presses "Set up Hubris", and the line under that button tells them so. It names the sitting it was
// made for, and keeps the reading's own clock: it is deleted a day after the reading was kept, so what the page says of
// the reading (a day) is true of its rows however they are held.
async function carryExport(sitting, session) {
  try {
    const rec = await recallReading();
    const kept = rec?.files?.find((f) => f.kind === "invoice_lines" && f.parsed?.rows?.length);
    const made = kept
      ? carryOf({ name: kept.name, text: start.invoiceLinesCsv(kept.parsed), lines: kept.parsed.rows.length, sitting, session, now: rec.saved_at })
      // this page opened again on the same card: the export carried the first time, for the sitting given this time
      : carryAgain(await idbDo("readonly", (s) => s.get(KEPT.carry)), { sitting, session });
    if (!made) { await forgetCarry(); return null; }
    await idbDo("readwrite", (s) => s.put(made, KEPT.carry));
    if (kept) await forgetReading();   // its rows are carried now: kept once
    return made;
  } catch { return null; }
}
async function forgetCarry() { try { await idbDo("readwrite", (s) => s.delete(KEPT.carry)); } catch {} }
/** A carried export a day old, or one that is not one, is deleted the next time this page opens. */
async function forgetOldCarry() {
  try { if (carryWhen(await idbDo("readonly", (s) => s.get(KEPT.carry))) === "drop") await forgetCarry(); } catch {}
}

/** Put a kept reading back on the page. */
async function restore(rec) {
  const kept = rec?.files?.find((f) => f.kind === "invoice_lines" && f.parsed?.rows?.length);
  if (!kept) return false;
  invoice = { name: kept.name, parsed: kept.parsed };
  await loadFoundLook();
  drawFound();
  zone(`${kept.name}: kept in this browser from your reading`, "loaded");
  return true;
}

// ----------------------------------------------------------- the pay button --
/** The card page, from the result's "Continue to checkout" or from a call's own link before any file: the same request each way. */
async function checkout(btn, { msg, off }) {
  if (btn.disabled) return;
  const label = btn.innerHTML;
  btn.disabled = true;
  btn.setAttribute("aria-busy", "true");
  btn.textContent = "Opening the card page…";
  setLine(msg, "");
  const back = () => { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.innerHTML = label; };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  let res, body;
  try {
    res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ platform: ROUTE, from: "/start" }),
      signal: ctl.signal,
    });
    body = await res.json().catch(() => ({}));
  } catch {
    clearTimeout(timer);
    back();
    return setLine(msg, "The card page did not open. Nothing was charged. Press the button again.");
  }
  clearTimeout(timer);
  if (res.status === 503) {
    btn.hidden = true;
    $(off).hidden = false;
    // the first screen carries no words for this until it happens: the call's button gets them here
    if (!$(off).textContent) $(off).textContent = `${start.NOT_SWITCHED_ON} To start today, email hagen.simmons@hubricon.com.`;
    return;
  }
  if (!res.ok || !body.url) {
    back();
    return setLine(msg, body.message || "The card page did not open. Nothing was charged. Press the button again.");
  }
  writeLS(KEY_SESSION, { id: body.session_id, at: Date.now(), route: ROUTE });
  await keepReading();
  location.assign(body.url);
}
$("found-card").addEventListener("click", () => checkout($("found-card"), { msg: "found-msg", off: "found-off" }));
$("meet-card-btn").addEventListener("click", () => checkout($("meet-card-btn"), { msg: "meet-msg", off: "meet-off" }));
// a call's own link: the pay button is on the first screen too, for an owner who said yes before dropping a file. The
// link sent before the call (&add=file) is only for adding the export, so it opens on the drop box with nothing to pay
if (meetToken && !adding) { $("meet-card").hidden = false; $("arrive").classList.add("is-meet"); }
// on a call's link the rest of the first screen waits under one line, for an owner still deciding
$("meet-more").addEventListener("click", () => {
  $("arrive").classList.toggle("is-meet", false);
  $("meet-more").setAttribute("aria-expanded", "true");
  $("meet-more").closest("p").hidden = true;
  document.querySelector(".sp-a").scrollIntoView({ block: "start", behavior: "smooth" });
  stackGo();
});
// the price band's button: on a call's link or a read file it pays, else it opens the picker
const meetFirst = () => !$("arrive").hidden && $("arrive").classList.contains("is-meet");
const readPays = () => view === "found" && !sample;
function stackGo() {
  const pays = meetFirst() || readPays();
  $("stack-go").textContent = pays ? "Continue to checkout" : sample && view === "found" ? "Choose your own file" : "Choose your file";
  $("stack-go-note").textContent = pays ? "The card form opens on the next screen." : "Read free, in this browser, before any card.";
}
$("stack-go").addEventListener("click", () => (meetFirst() ? $("meet-card-btn").click() : readPays() ? $("found-card").click() : dropInput.click()));

// ------------------------------------------------------- back from the card --
/** The server's word on one Checkout Session, asked until it is final. */
async function checkPayment(id, from, { again = false } = {}) {
  const began = Date.now();
  // read before anything is confirmed: confirming forgets the kept session
  const own = ownCheckout(id);
  for (;;) {
    let res, body;
    try {
      // sit=1: a card page this browser opened may come back with a setup sitting, straight into the owner app (lib/sitting.js)
      res = await fetch(`/api/checkout-session?session_id=${encodeURIComponent(id)}${own ? "&sit=1" : ""}`, { headers: { accept: "application/json" }, cache: "no-store" });
      body = await res.json().catch(() => ({}));
    } catch {
      res = null;
    }
    if (res && res.status === 404) return notFound(from);
    if (res && res.ok && body.status === "paid") return paid(body, id, { own, again });
    if (res && res.ok && (body.status === "open" || body.status === "expired")) return notPaid(body.status);
    if (res && res.ok && body.status === "processing") {
      paidHead(start.HEADLINES.confirming, ["Keep this page open. Do not pay again."]);
    } else if (from === "stored") {
      // A card page this browser opened and never came back from: with no answer, say
      // nothing about it and show the page as it is. The id is kept for the next visit.
      show("arrive");
      return;
    } else {
      // 503, 502, 429, a network failure, or an answer this page does not know: never a guess.
      paidHead(start.HEADLINES.couldNotCheck, ["Do not pay again. This page asks again on its own."]);
    }
    await sleep(Date.now() - began < 60000 ? 3000 : 15000);
  }
}

function paidHead(head, lines) {
  show("paid");
  $("paid-head").textContent = head;
  setLine("paid-line-1", lines[0]);
  setLine("paid-line-2", lines[1]);
  $("paid-files").hidden = true;
}

async function notPaid(status) {
  dropLS(KEY_SESSION);
  const restored = await restore(await recallReading());
  show("not-paid");
  $("np-head").textContent = restored ? start.HEADLINES.stillHere : status === "expired" ? start.HEADLINES.expired : start.HEADLINES.open;
  $("np-line").textContent = restored
    ? "Kept in this browser, and used for a day. No charge was made."
    : (status === "expired" ? "No charge was made. Open the link our team sent you to try again." : "Open the link our team sent you to finish paying.");
}

async function notFound(from) {
  dropLS(KEY_SESSION);
  if (from === "paid") dropLS(KEY_PAID);
  if (from !== "address") { show("arrive"); return; }
  show("not-paid");
  $("np-head").textContent = start.HEADLINES.notFound;
  $("np-line").textContent = "If you paid, your Hubricon email has your sign-in link.";
}

/** Back with ?cancelled=1 and no session this browser kept: the address alone proves nothing. */
async function leftCardPage() {
  const restored = await restore(await recallReading());
  show("not-paid");
  $("np-head").textContent = restored ? start.HEADLINES.stillHere : start.HEADLINES.left;
  $("np-line").textContent = restored ? "Kept in this browser, and used for a day." : "Open the link our team sent you to go back to it.";
}

$("forget").addEventListener("click", async () => {
  dropLS(KEY_PAID); dropLS(KEY_SESSION); dropLS(KEY_SITTING);
  await forgetReading();
  await forgetCarry();
  location.replace(location.pathname);
});

// ============================================================================
// ---- after payment ----
// Runs only once GET /api/checkout-session has answered "paid" for this browser's session: one button into setup
// in the owner app (lib/paid.js says how this screen goes), and the export this browser read carried there.
async function paid(answer, id, { own = false, again = false } = {}) {
  // the day the card was saved stays the day it was first confirmed here
  const prior = readLS(KEY_PAID);
  const savedAt = prior?.id === id && prior.at ? prior.at : Date.now();
  const kept = writeLS(KEY_PAID, { id, at: savedAt, route: ROUTE, ...(own ? { own: true } : {}) });
  dropLS(KEY_SESSION);
  if (kept && params.has("session_id")) history.replaceState(null, "", location.pathname);

  show("paid");
  $("paid-files").hidden = false;
  $("paid-head").textContent = start.HEADLINES.paidTree;
  const paidCode = await import("/lib/paid.js").catch(() => null);
  setLine("paid-line-1", start.PAID_LINE);
  setLine("paid-line-2", "");
  // the email only where it is the buyer's own to see: this browser's card page, or Stripe's own way back
  const rows = paidCode?.details(savedAt, own || params.has("session_id") ? answer.email : null) ?? [];
  $("paid-details").replaceChildren(...rows.map(([k, v]) => { const row = document.createElement("div"); for (const [tag, t] of [["dt", k], ["dd", v]]) row.append(Object.assign(document.createElement(tag), { textContent: t })); return row; }));
  $("paid-details").hidden = !rows.length;
  const given = own && typeof answer.sitting === "string" && /^[A-Za-z0-9_-]{60,600}$/.test(answer.sitting) ? answer.sitting : null;
  const sitting = given && seat(given) ? given : null;
  $("paid-app-line").hidden = Boolean(sitting);
  const askingAgain = own && !given && !again && Date.now() - savedAt < 5 * 60 * 1000;
  if (askingAgain) setTimeout(() => checkPayment(id, "paid", { again: true }), 1500);
  const carry = sitting ? await carryExport(sitting, id) : null;
  if (!sitting && !askingAgain) { await forgetCarry(); await forgetReading(); }
  setLine("paid-carry", carrySaid(carry));
  $("paid-tree").hidden = false;
}

// ---------------------------------------------------------------- the start --
async function begin() {
  const fromAddress = params.get("session_id");
  const keptPaid = readLS(KEY_PAID);
  const keptSession = readLS(KEY_SESSION);
  const id = fromAddress || keptPaid?.id || keptSession?.id || null;
  const from = fromAddress ? "address" : keptPaid?.id ? "paid" : keptSession?.id ? "stored" : null;
  if (id) return checkPayment(id, from);
  if (params.get("cancelled") === "1") return leftCardPage();
  await recallReading();   // deletes a kept reading older than a day; shows nothing
  await forgetOldCarry();  // and a carried export of the same age
  // a file dropped while that was looked up has already changed the page: keep what it shows
  if (view === "arrive") show("arrive");
}
// once this module has finished loading, so every part of it below exists
queueMicrotask(begin);
