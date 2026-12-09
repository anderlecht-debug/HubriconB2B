// /start: one page, four states (the offer decisions of 27 and 29 Nov 2026: the referee).
//   A, arrive:        drop the invoice export (or a bank's CSV, or a Shopify or Amazon export); the four columns
//                     it reads are named under the box, and again beside any file it cannot read.
//   F, found:         a distributor's invoice export, read here (section 14.2, lib/found.js): the total, the
//                     cost of waiting, the three biggest finds, their tree, "Pay $1,000 and start" or "Walk me through it".
//   B, their numbers: a bank statement, an invoice list or a store's export, read in this browser,
//                     nothing uploaded, beside the pay button.
//   C, card saved:    back from Stripe: send the files.
//   D, not paid:      cancelled, open or expired: their numbers and the button again.
// A file is read with File.text(): a bank statement or invoices by /lib/bank.js, a store's export
// by /lib/call.js, all through /lib/start.js. A bank file or invoices are kept only as lib/bank.js
// read them (dates, masked descriptions, amounts), never as dropped. Above the marker "after
// payment" the requests are the public rate card, the pay button, the payment check, and since 4 Dec 2026
// (section 14.2) the invoice result's two notes to /api/book: the figures Hubris found, so Hagen hears of a
// drop at once (with the Meet's token, as it came, when the page was opened from a Meet's own file link, so
// the figures land on that Meet's demo), and a Meet when the visitor books one. None carries a file or a row; the
// upload is below it and runs only for a buyer the server has said is paid, and a bank file or invoices go
// up only as lib/bank.js's rewrite.
import * as start from "/lib/start.js";
import { dropNotice, foundModel, linesOf } from "/lib/found.js";
import { bookTimes } from "/lib/book.js";
import { carryAgain, carryOf, carrySaid, carryWhen, KEPT, keptDo } from "/lib/carry.js";
// Their tree's code (lib/tree.js and lib/tree_data.js, about a third of this page's script) loads once a file is
// dropped, never before the first screen: scripts/start-page.test.mjs holds the first screen to its budget.
let treeCode = null;
const loadTree = () => (treeCode ??= Promise.all([import("/lib/tree_data.js"), import("/lib/tree.js")]));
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
const meetToken = params.get("meet");   // a Meet's own file link (lib/meet_token.js); dropNotice drops anything else
const BANDS = ["arrive", "found", "numbers", "paid", "not-paid", "stack", "objections"];
const KEY_SESSION = "hubricon_start_session";
const KEY_PAID = "hubricon_start_paid";
const DAY = 24 * 60 * 60 * 1000;

const files = {};            // kind -> { name, parsed, text? } (a bank statement or invoices keep no text)
// the kinds kept only as lib/bank.js read them: dates, masked descriptions, amounts
const READ_ONLY = new Set(["bank_statement", "invoices", "invoice_lines"]);
let costShare = null;        // a store's typed cost share
let pick = null;             // the product the visitor picked
let model = null;            // a store's reading on screen
let bankM = null;            // a bank statement's reading on screen
let invM = null;             // the invoices' reading on screen
let rcNow = null;            // the rate card, once loaded (a store's reading needs it)
let view = "arrive";
// Henderson Supply's made-up invoices, for a visitor with no file at hand: labelled, told to nobody, never paid for
const SAMPLE = "/samples/MADE-UP-henderson-invoice-lines.csv";
let sample = false;

const urlPlatform = ["shopify", "amazon"].includes(String(params.get("platform") || params.get("p") || "").toLowerCase())
  ? String(params.get("platform") || params.get("p")).toLowerCase() : null;
const urlKind = String(params.get("kind") || "").toLowerCase();
/** Where they sell: the file decides once one is read, else the link they came by, else Shopify. */
const platformNow = () => model?.platform ?? (files.fee_preview || files.inventory_health ? "amazon" : files.shopify_products || files.shopify_orders ? "shopify" : urlPlatform ?? "shopify");
/** What the page has read: a distributor's invoice export (its setup is the owner app's), a bank statement, or a store's export. */
const routeNow = () => (files.invoice_lines ? "tree"
  : files.bank_statement || files.invoices ? "bank"
  : files.shopify_products || files.shopify_orders || files.fee_preview || files.inventory_health ? platformNow()
  : null);
const fileRead = () => Boolean(bankM || invM || model);

// ------------------------------------------------------------- the rate card --
const rateCard = fetch("/ratecard.json").then((r) => (r.ok ? r.json() : Promise.reject(new Error(`rate card ${r.status}`))));
rateCard.then((rc) => { rcNow = rc; }).catch(() => {});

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
const table = (head, rows) => `<thead><tr>${head.map((h, i) => `<th${i ? ' class="num"' : ""}>${esc(h)}</th>`).join("")}</tr></thead>`
  + `<tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="num"' : ""}>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>`;
const facts = (list) => list.map((f) => `<tr><th scope="row">${esc(f.k)}</th><td>${esc(f.v)}<span class="yours-sub">${esc(f.sub ?? f.source)}</span></td></tr>`).join("");

/** Show the bands of one view; every other band is hidden. A file read replaces the first screen with its numbers. */
function show(name) {
  view = name;
  const on = {
    arrive: ["arrive"],
    found: ["found"],
    numbers: ["numbers"],
    paid: ["paid"],
    "not-paid": ["not-paid", ...(fileRead() ? ["numbers"] : ["arrive"])],
  }[name];
  if (name !== "paid") on.push("stack", "objections");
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

function moveZone(slot, label) {
  $(slot).append(drop);
  dropLabel.textContent = label;
}

/** The drop zone sits on the first screen while it shows, else under the numbers. */
function place() {
  if (view === "paid") return;
  const first = !$("arrive").hidden;
  const slot = view === "found" ? (foundM?.clears ? "found-side-zone" : "found-zone") : first ? "arrive-zone" : "numbers-zone";
  if (drop.parentElement.id !== slot) $(slot).prepend(drop);
  $("drop-choose").textContent = view === "found" ? (sample ? "Choose your own file" : "Choose another file") : "Choose file";
  dropLabel.textContent = view === "found" ? (sample ? "Now try your own invoice export" : "Drop a newer export here to read it instead.")
    : first ? ARRIVE_LABEL
    : files.bank_statement && !files.invoices ? "Drop your invoices here too, or a newer statement."
    : files.invoices && !files.bank_statement ? "Drop your bank's CSV here too, or newer invoices."
    : files.bank_statement ? "Drop a newer statement or newer invoices here."
    : model?.platform === "shopify" ? (files.shopify_orders ? "Drop a newer export here to read it instead." : "Add your Orders export here to see a month.")
    : model?.platform === "amazon" ? (files.inventory_health ? "Drop a newer report here to read it instead." : "Add Manage Inventory Health here to see the monthly fees.")
    : ARRIVE_LABEL;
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
  if (!picked.length) return;
  if (view === "paid") return afterPayment.took(picked);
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
/** Read each dropped file here, in this browser. A new main file replaces the old one. */
async function readFiles(picked) {
  drop.setAttribute("aria-busy", "true");
  loadTree().catch(() => {});
  loadFoundLook();
  let last = null;
  for (const file of picked) {
    zone(`Reading ${file.name}…`);
    let text;
    try { text = await file.text(); } catch { last = { bad: [`${file.name} could not be opened.`, "Save it again as .csv and drop it here."] }; continue; }
    const got = start.readExport(file.name, text);
    // a file it cannot read is asked for by the four columns, all four named (section 14.2)
    if (got.error) { last = { bad: got.ask ? [got.ask, start.COLUMNS_LINE] : [got.error, got.detail] }; continue; }
    const kind = start.FILE_KINDS[got.kind];
    // One source at a time: a bank file clears a store's, and the other way round.
    for (const k of Object.keys(files)) if (start.FILE_KINDS[k].platform !== kind.platform) delete files[k];
    // a bank statement or invoices are kept only as read: dates, masked descriptions, amounts
    files[got.kind] = READ_ONLY.has(got.kind) ? { name: file.name, parsed: got.parsed } : { name: file.name, text, parsed: got.parsed };
    if (kind.primary) pick = null;
    last = { ok: `${file.name}: ${start.doneLine(got.kind, got.parsed)}`, kind: got.kind };
  }
  drop.removeAttribute("aria-busy");
  if (last?.bad && !last.ok) zone(last.bad, "bad");
  // a distributor's invoice export: the page changes in place to what Hubris found (section 14.2)
  if (last?.kind === "invoice_lines") {
    if (sample) zone("A CSV, one line per product sold. Read in this browser, like the sample.");
    else zone(`Read: ${files.invoice_lines.parsed.rows.length.toLocaleString("en-US")} invoice lines.`, "loaded");
    await loadFoundLook();
    drawFound();
    show("found");
    $("found").scrollIntoView({ block: "start" });
    tellHagen();
    return;
  }
  if (!files.shopify_products && !files.fee_preview && !files.bank_statement && !files.invoices) {
    if (last?.ok) zone(`${last.ok}. ${files.shopify_orders ? "Now drop your Products export." : "Now drop your Fee Preview report."}`, "loaded");
    return;
  }
  if (!files.bank_statement && !files.invoices) {
    try { rcNow = await rateCard; } catch { zone(["This page could not load its rate card.", "Reload and drop the file again."], "bad"); return; }
  }
  if (last?.ok) zone(last.ok, "loaded");
  draw();
  if (view !== "numbers") {
    show(view === "not-paid" ? "not-paid" : "numbers");
    $(view === "not-paid" ? "not-paid" : "numbers").scrollIntoView({ block: "start" });
  }
}

// ------------------------------------------------------- what the invoices show --
let foundM = null, told = null;
const lineTable = (rows) => `<div class="table-scroll" tabindex="0"><table class="data"><thead><tr><th>Line</th><th>Date</th><th>Account</th><th>Product</th><th class="num">Amount</th></tr></thead>`
  + `<tbody>${rows.map((l) => `<tr><td>${l.line}</td><td>${esc(l.when)}</td><td>${esc(l.who)}</td><td>${esc(l.what)}</td><td class="num">${esc(l.amount)}</td></tr>`).join("")}</tbody></table></div>`;
function findRow(x, rows) {
  return `<li class="fd-find"><span class="fig-k">${esc(x.tag)}</span><b class="fd-who">${esc(x.who)}</b><span class="fd-why">${esc(sample ? x.why.replace("your other", "Henderson Supply's other") : x.why)}</span>`
    + `<span class="fd-range"><span class="money">${esc(x.near)}</span><span class="fd-yr">a year</span></span>`
    + `<details class="fd-lines"><summary>Show the invoice lines</summary>${lineTable(linesOf(rows, x.lines))}</details></li>`;
}
function drawFound() {
  const f = files.invoice_lines;
  const rows = f.parsed.rows;
  foundM = foundModel(rows, { file: f.name });
  // the sample says what it is wherever it shows
  $("found").classList.toggle("is-sample", sample);
  $("found-head").textContent = sample ? "Here's what a sample file shows." : foundM.headline;
  $("found-ribbon").hidden = !sample;
  $("found-total").textContent = foundM.total;
  $("found-under").textContent = sample ? "to win back, found in the invoices of Henderson Supply, an invented distributor." : foundM.under;
  // what was read
  const span = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  $("found-read").textContent = rows.length ? [f.name, `${rows.length.toLocaleString("en-US")} lines`, `${span(rows[0].when)} to ${span(rows.at(-1).when)}`, `${foundM.accounts} accounts`].join(" · ") : "";
  $("found-tree-k").textContent = sample ? "HENDERSON SUPPLY'S TREE, AN INVENTED EXAMPLE" : "YOUR TREE, FROM THIS FILE";
  $("found-tree-cap").textContent = sample ? "Each branch is one of Henderson Supply's accounts, with what it bought in the file's last 12 months."
    : "Each branch is one of your accounts, with what it bought from you in the file's last 12 months.";
  $("found-side-k").textContent = sample ? "NOW YOUR OWN FILE" : "WHAT HAPPENS WHEN YOU START";
  $("found-wait").hidden = !foundM.waiting;
  $("found-wait").textContent = foundM.waiting ?? "";
  // under the bar: the honest note, and nothing after it
  $("found-note").hidden = foundM.clears;
  $("found-note").textContent = foundM.note ?? "";
  for (const el of document.querySelectorAll("#found .fd-band, #found-more")) el.hidden = !foundM.clears;
  if (!foundM.clears) return;
  $("found-top").innerHTML = foundM.top.map((x) => findRow(x, rows)).join("");
  $("found-all").hidden = !foundM.rest.length;
  $("found-all-k").textContent = `See all ${foundM.count} finds`;
  $("found-rest").innerHTML = foundM.rest.map((x) => findRow(x, rows)).join("");
  // their own tree, from this file, at the far level: shown once it is drawn, so it is never blank
  const fig = $("found-tree").closest("figure");
  fig.hidden = true;
  loadTree().then(([{ treeFrom }, { drawTapestry }]) => {
    if (files.invoice_lines !== f) return;   // a newer file was dropped meanwhile
    const tree = treeFrom({ rows, setup: { business: sample ? "Henderson Supply" : "Your accounts" }, files: { invoices: f.name } });
    const phone = innerWidth <= 640;
    $("found-tree").innerHTML = drawTapestry(tree, { level: "far", width: phone ? 390 : 1120, height: phone ? 500 : 640, phone,
      names: foundM.top.map((x) => x.who), most: phone ? 4 : 8, flat: true, crest: false, bought: true, gap: phone ? 5 : 7, ground: phone ? 0.88 : 0.8 });
    fig.hidden = false;
  }).catch(() => {});
}
/** Hagen hears of the drop at once: the figures only, and the number only with the box ticked. */
function tellHagen() {
  if (sample) return;   // the sample is nobody's file: Hagen hears of real drops only
  const key = `${files.invoice_lines.name}|${files.invoice_lines.parsed.rows.length}`;
  if (told === key || !foundM) return;
  told = key;
  const body = dropNotice(foundM, { phone: $("drop-phone").value, okToText: $("drop-ok").checked, meet: meetToken });
  fetch("/api/book", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => {});
}

// Walk me through it: today's Meet times (or the next weekday's), and the booking with the figures (lib/book.js)
let walkAt = null;
function drawTimes(times) {
  const day = times[0]?.day;
  const same = times.filter((t) => t.day === day);
  $("found-times").innerHTML = $("found-times").querySelector("legend").outerHTML + (same.length
    ? same.map((t) => `<label class="bk-time"><input type="radio" name="at" value="${esc(t.at)}"${t.at === walkAt ? " checked" : ""}> <span>${esc(t.day)} · ${esc(t.when)}</span></label>`).join("")
    : `<p class="cta-note">No open times in the next few days. Come back tomorrow for new ones.</p>`);
}
$("found-walk").addEventListener("click", () => {
  // the sample is nobody's file: a Meet booked from it would carry invented figures, so it opens /book instead
  if (sample) { location.href = "/book"; return; }
  const open = $("found-meet").hidden;
  $("found-meet").hidden = !open;
  $("found-walk").setAttribute("aria-expanded", String(open));
  if (open) { drawTimes(bookTimes(new Date())); $("found-meet").scrollIntoView({ block: "nearest" }); }
});
$("found-times").addEventListener("change", (e) => { if (e.target.name === "at") walkAt = e.target.value; });
$("found-meet").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!walkAt) return setLine("found-said", "Pick a time first.");
  const field = (k) => $("found-meet").elements.namedItem(k).value;
  const booking = { at: walkAt, figures: foundM.kept, accounts: Number(field("accounts")), tools: field("tools"), first: field("first"), business: field("business"),
    city: field("city"), email: field("email"), phone: $("drop-phone").value, okToText: $("drop-ok").checked, website: field("website"),
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
  $("found-book").disabled = true;
  setLine("found-said", "Booking…");
  let res, data = {};
  try { res = await fetch("/api/book", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(booking) }); data = await res.json(); }
  catch { res = { status: 0 }; }
  $("found-book").disabled = false;
  if (res.status !== 200) {
    setLine("found-said", data.say ?? "That didn't go through. Try again in a minute.");
    if (data.times) { walkAt = null; drawTimes(data.times); }
    return;
  }
  const b = data.booked;
  const ics = URL.createObjectURL(new Blob([b.ics], { type: "text/calendar" }));
  $("found-meet").innerHTML = `<p class="fig-k">BOOKED</p><p class="lede">${esc(b.label ?? "")}. I'll send the Google Meet invite to ${esc(booking.email)}, and I'll have your numbers open when we start.</p>`
    + `<p><a class="btn-ghost" href="${ics}" download="hubricon-meet.ics">Add it to my calendar</a></p>`;
});

// ------------------------------------------------------------ their numbers --
let foldsFor = null;          // the files the folds were drawn for, so a redraw never closes them
function draw() {
  bankM = files.bank_statement ? start.bankModel(files.bank_statement) : null;
  invM = files.invoices ? start.invoicesModel(files.invoices) : null;
  model = !bankM && !invM && rcNow && (files.shopify_products || files.fee_preview) ? start.readingModel(rcNow, files, { costShare, pick }) : null;
  if (model) pick = model.pick;

  $("numbers-head").textContent = bankM ? bankM.headline : invM ? invM.headline : model ? model.headline : start.HEADLINES.bank;
  $("numbers-line").textContent = bankM ? start.LINES.bank : invM ? start.LINES.invoices : start.LINES.store;
  // a bank file leads with what goes out on repeat, when that is at least a year of the fee
  const lead = bankM ? start.yearLead(start.repeatModel(bankM.analysis, { fileEnd: bankM.lastDate })) : null;
  $("b-year").hidden = !lead;
  if (lead) { $("b-year-num").textContent = lead.figure; $("b-year-sub").textContent = lead.sub; }

  // a bank statement, and invoices: each in its own block, read the same way
  for (const [id, m] of [["bank", bankM], ["invoices", invM]]) {
    $(id).hidden = !m;
    if (!m) continue;
    $(`${id}-from`).textContent = m.from;
    $(`${id}-facts`).innerHTML = facts(m.facts);
    $(`${id}-read`).textContent = `${m.read} ${m.notes.join(" ")}`;
  }
  if (foldsFor?.[0] !== files.bank_statement || foldsFor?.[1] !== files.invoices) {
    foldsFor = [files.bank_statement, files.invoices];
    $("bank-folds").innerHTML = [...(bankM?.folds || []), ...(invM?.folds || [])].map((f) => `<details class="fold" id="${esc(f.id)}"><summary>${esc(f.title)}</summary>`
      + `<div class="fold-body"><p>${esc(f.note)}</p><div class="table-scroll" tabindex="0"><table class="data">${table(f.head, f.rows)}</table></div></div></details>`).join("");
  }

  // a store's export
  drawStore();

  // the first calls
  const calls = start.firstMoves({ bank: bankM, invoices: invM });
  $("calls").hidden = !calls.length;
  $("calls-list").innerHTML = calls.map((c) => `<li>${esc(c.text)} <span class="tone">${esc(c.grade)}</span></li>`).join("");
  place();
}

function drawStore() {
  $("reading").hidden = !model;
  $("tiles").hidden = !model;
  $("maths").hidden = !model || !model.table.rows.length;
  if (!model) return;
  $("reading-from").textContent = model.from;
  // the one typed number: always on Amazon, on Shopify only when the file carries no cost
  // (and, once typed, it stays where it can be changed)
  const askCost = model.needsCost || model.platform === "amazon" || costShare != null;
  $("knob").hidden = !askCost;
  $("knob-ask").textContent = model.costAsk;
  $("knob-alt").textContent = model.costAlt;

  const lead = model.lead;
  $("lead").hidden = !lead;
  if (lead) {
    $("lead-k").textContent = `${lead.label} · ${lead.source.replace(/^estimate, /, "")}`;
    $("lead-v").className = `board-big${lead.money ? " money" : ""}`;
    $("lead-v").innerHTML = `${esc(lead.value)}<span class="est">estimate</span>`;
    $("lead-why").textContent = lead.why;
    $("pick").innerHTML = model.options.map((o) => `<option value="${esc(o.key)}"${o.key === model.pick ? " selected" : ""}>${esc(o.label)}</option>`).join("");
    $("pick-why").textContent = model.pickWhy;
  }
  $("receipt").innerHTML = model.receipt.map((r) => `<tr><th scope="row">${esc(r.k)}</th><td>${esc(r.v)}<span class="yours-sub">${esc(r.source)}</span></td></tr>`).join("");
  $("receipt-wrap").hidden = !model.receipt.length;
  // an empty slot says what fills it, a step quieter; a figure says which file it came from
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  $("tiles").innerHTML = model.tiles.map((t) => `<div><dt class="${t.money ? "money" : t.empty ? "tone" : ""}">${esc(t.v)}</dt><dd>${esc(t.k)}. <span class="tone">${esc(cap(t.source))}.</span></dd></div>`).join("");
  $("maths-note").textContent = model.note;
  $("maths-table").innerHTML = model.table.rows.length ? table(model.table.head, model.table.rows) : "";
}

$("pick").addEventListener("change", () => { pick = $("pick").value; draw(); });
$("cost").addEventListener("input", () => {
  const v = parseFloat($("cost").value);
  costShare = Number.isFinite(v) && v >= 1 && v <= 95 ? v / 100 : null;
  draw();
});

// ------------------------------------------------------- keeping the reading --
// Written only when the visitor goes to the card page, so their numbers are here when
// they come back (the line beside the button says so). Used for a day at most: a browser runs
// nothing while the page is closed, so a reading older than a day is deleted the next time this
// page opens (begin() calls recallReading), and the page and the privacy policy say exactly that.
// A bank statement or invoices are kept as lib/bank.js read them, never as dropped.
// The store itself is opened in lib/carry.js, the one way this page and the owner app both open it.
const IDB = { key: KEPT.reading };
const idbDo = keptDo;
async function keepReading() {
  try {
    await idbDo("readwrite", (s) => s.put({
      files: Object.entries(files).map(([kind, f]) => (READ_ONLY.has(kind) ? { kind, name: f.name, parsed: f.parsed } : { kind, name: f.name, text: f.text })),
      costShare, pick, platform: platformNow(), route: routeNow(), saved_at: Date.now(),
    }, IDB.key));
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

// A distributor's invoice export, carried into setup so it is dropped once (lib/carry.js). Written when the card is
// saved: the rows this page read, put back on their own lines as CSV, in place of the reading they came from. The
// owner app sends it when the owner presses "Set up my tree", and the line under that button tells them so. It names
// the sitting it was made for, and keeps the reading's own clock: it is deleted a day after the reading was kept,
// so what the page says of the reading (a day) is true of its rows however they are held.
async function carryExport(sitting, session) {
  try {
    const rec = await recallReading();
    const kept = rec?.files?.find((f) => f.kind === "invoice_lines" && f.parsed?.rows?.length);
    const made = kept
      ? carryOf({ name: kept.name, text: start.invoiceLinesCsv(kept.parsed), lines: kept.parsed.rows.length, sitting, session, now: rec.saved_at })
      // this page opened again on the same card: the record made the first time, for the sitting given this time
      : carryAgain(await idbDo("readonly", (s) => s.get(KEPT.carry)), { sitting, session });
    if (!made) { await forgetCarry(); return null; }
    await idbDo("readwrite", (s) => s.put(made, KEPT.carry));
    if (kept) await forgetReading();   // its rows are the record now: kept once
    return made;
  } catch { return null; }
}
async function forgetCarry() { try { await idbDo("readwrite", (s) => s.delete(KEPT.carry)); } catch {} }
/** A record a day old, or one that is not a record, is deleted the next time this page opens. */
async function forgetOldCarry() {
  try { if (carryWhen(await idbDo("readonly", (s) => s.get(KEPT.carry))) === "drop") await forgetCarry(); } catch {}
}

/** Put a kept reading back on the page: the same files, the same product. */
async function restore(rec) {
  if (!rec) return false;
  for (const f of rec.files || []) {
    if (READ_ONLY.has(f.kind) && f.parsed?.rows) { files[f.kind] = { name: f.name, parsed: f.parsed }; continue; }
    const got = start.readExport(f.name, f.text ?? "");
    if (got.kind && !READ_ONLY.has(got.kind)) files[got.kind] = { name: f.name, text: f.text, parsed: got.parsed };
  }
  costShare = rec.costShare ?? null;
  pick = rec.pick ?? null;
  if (costShare != null) $("cost").value = String(Math.round(costShare * 1000) / 10);
  if (files.shopify_products || files.fee_preview) { try { rcNow = await rateCard; } catch { return false; } }
  draw();
  if (!fileRead()) return false;
  const main = files.bank_statement?.name || files.invoices?.name || files.shopify_products?.name || files.fee_preview?.name;
  if (main) zone(`${main}: kept in this browser from your reading`, "loaded");
  return true;
}

// ----------------------------------------------------------- the pay button --
const pay = $("pay");

/**
 * The card page, from the pay button, from the invoice result's "Pay $1,000 and start", or from a Meet's own link before
 * any file (route: the owner said yes to Hagen, so it is a distributor's): the same request each way.
 */
async function checkout(btn, { msg, off, route = null }) {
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
      // the route this page read: a distributor's invoices or a bank statement, or the store a file came from
      body: JSON.stringify({ platform: route ?? routeNow() ?? platformNow(), from: "/start" }),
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
    // the first screen carries no words for this until it happens: the Meet's button gets them here
    if (!$(off).textContent) $(off).textContent = `${start.NOT_SWITCHED_ON} To start today, email hagen.simmons@hubricon.com.`;
    return;
  }
  if (!res.ok || !body.url) {
    back();
    return setLine(msg, body.message || "The card page did not open. Nothing was charged. Press the button again.");
  }
  writeLS(KEY_SESSION, { id: body.session_id, at: Date.now(), route: route ?? routeNow() });
  await keepReading();
  location.assign(body.url);
}
pay.addEventListener("click", () => checkout(pay, { msg: "pay-msg", off: "pay-off" }));
$("found-card").addEventListener("click", () => checkout($("found-card"), { msg: "found-msg", off: "found-off" }));
// a Meet's own link: the pay button is on the first screen too, for an owner who said yes before dropping a file
if (meetToken) { $("meet-card").hidden = false; $("arrive").classList.add("is-meet"); stackGo(); }
// on a Meet's link the rest of the first screen waits under one line, for an owner still deciding
$("meet-more").addEventListener("click", () => {
  $("arrive").classList.toggle("is-meet", false);
  $("meet-more").setAttribute("aria-expanded", "true");
  $("meet-more").closest("p").hidden = true;
  document.querySelector(".sp-a").scrollIntoView({ block: "start", behavior: "smooth" });
  stackGo();
});
// the price band's button: on a Meet's link or a read file it pays, else it opens the picker
const readPays = () => view === "found" && !sample && !$("found-more").hidden;
function stackGo() {
  const pays = !$("arrive").hidden && $("arrive").classList.contains("is-meet") || readPays();
  $("stack-go").textContent = pays ? "Pay $1,000 and start" : sample && view === "found" ? "Choose your own file" : "Choose your file";
  $("stack-go-note").textContent = pays ? "The card form opens on the next screen." : "Read free, in this browser, before any card.";
}
$("stack-go").addEventListener("click", () => ($("arrive").classList.contains("is-meet") && !$("arrive").hidden ? $("meet-card-btn").click() : readPays() ? $("found-card").click() : dropInput.click()));
$("meet-card-btn").addEventListener("click", () => checkout($("meet-card-btn"), { msg: "meet-msg", off: "meet-off", route: "tree" }));

// ------------------------------------------------------- back from the card --
/** The server's word on one Checkout Session, asked until it is final. */
async function checkPayment(id, from, { again = false } = {}) {
  const began = Date.now();
  // read before anything is confirmed: confirming forgets the kept session
  const own = ownCheckout(id);
  for (;;) {
    let res, body;
    try {
      // sit=1: a distributor's own card page may come back with a setup sitting, straight into the owner app (lib/sitting.js)
      res = await fetch(`/api/checkout-session?session_id=${encodeURIComponent(id)}${own ? "&sit=1" : ""}`, { headers: { accept: "application/json" }, cache: "no-store" });
      body = await res.json().catch(() => ({}));
    } catch {
      res = null;
    }
    if (res && res.status === 404) return notFound(from);
    if (res && res.ok && body.status === "paid") return afterPayment.paid(body, id, { own, again });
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
    : (status === "expired" ? "No charge was made. Drop your file again." : "Drop your file again to see your numbers.");
}

async function notFound(from) {
  dropLS(KEY_SESSION);
  if (from === "paid") dropLS(KEY_PAID);
  if (from !== "address") { show("arrive"); return; }
  show("not-paid");
  $("np-head").textContent = start.HEADLINES.notFound;
  $("np-line").textContent = "If you paid, your Hubricon email has your upload link.";
}

/** Back with ?cancelled=1 and no session this browser kept: the address alone proves nothing. */
async function leftCardPage() {
  const restored = await restore(await recallReading());
  show("not-paid");
  $("np-head").textContent = restored ? start.HEADLINES.stillHere : start.HEADLINES.left;
  $("np-line").textContent = restored ? "Kept in this browser, and used for a day." : "Drop your file again to see your numbers.";
}

$("forget").addEventListener("click", async () => {
  dropLS(KEY_PAID); dropLS(KEY_SESSION); dropLS(KEY_SITTING);
  await forgetReading();
  await forgetCarry();
  location.replace(location.pathname);
});

// ---------------------------------------------------------------- the start --
async function begin() {
  // a seller's link opens the store steps: /start?platform=amazon|shopify, or /start?kind=store
  if (urlPlatform || urlKind === "store") $("sell-online").open = true;
  if (urlPlatform === "amazon") { $("steps-amazon").open = true; $("steps-shopify").open = false; }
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

// ============================================================================
// ---- after payment ----
// Everything below runs only once GET /api/checkout-session has answered "paid" for this
// browser's session: the upload of the files they send, to their own upload link. A bank
// statement or invoices go up only as lib/bank.js's rewrite (date, description with long
// numbers masked, amount), never the file as dropped.
const afterPayment = (() => {
  let token = null, platform = "shopify", lane = "shopify";
  const carried = {};     // report type -> { name, blob, period } kept from the reading
  const sent = {};        // report type -> "sending" | "sent" | an error sentence
  let cards = {};         // the server's word on each file, from GET /api/intake
  let timer = null;
  const TYPE = { shopify_products: "shopify_products", shopify_orders: "shopify_orders", bank_statement: "bank_statement", invoices: "invoices" };
  const ROWS = {
    shopify: [
      [TYPE.shopify_products, "1. Products", "The export you already have."],
      [TYPE.shopify_orders, "2. Orders, last 6 months", "Orders, Export, Orders by date, set the range, Plain CSV file, Export orders. Shopify emails this one."],
    ],
    bank: [
      [TYPE.bank_statement, "1. Bank statement", "Last 12 months, CSV."],
      [TYPE.invoices, "2. Invoices, optional", "Your invoicing software's export, last 12 months, CSV."],
    ],
  };
  const MAX_BYTES = 52428800;
  const today = () => new Date().toLocaleDateString("en-CA");
  const csv = (text) => new Blob([text], { type: "text/csv" });

  /** The card-saved screen from the reading this browser kept (lib/start.js paidModel). False
   *  when nothing was kept, and the plain upload screen shows instead. */
  function drawWin(rec) {
    const fileOf = (kind) => rec?.files?.find((f) => f.kind === kind && f.parsed?.rows);
    const st = fileOf("bank_statement"), iv = fileOf("invoices");
    let w = null;
    try {
      w = start.paidModel({
        bank: st ? start.bankModel({ name: st.name, parsed: st.parsed }) : null,
        invoices: iv ? start.invoicesModel({ name: iv.name, parsed: iv.parsed }) : null,
      });
    } catch { w = null; }
    if (!w) { $("paid-win").hidden = true; $("paid-win-2").hidden = true; return false; }
    $("pw-flag").textContent = w.flag;
    $("pw-year").hidden = !w.year;
    if (w.year) {
      $("pw-year-num").textContent = w.year.figure;
      $("pw-year-unit").textContent = w.year.unit;
      $("pw-year-sub").textContent = w.year.sub;
    }
    $("pw-call-what").textContent = w.first.what;
    $("pw-call-worth").textContent = w.first.worth || "";
    $("pw-call-worth").parentElement.hidden = !w.first.worth;
    $("pw-call-move").textContent = `The call: ${w.first.move}`;
    $("pw-call-grade").textContent = w.first.grade;
    $("pw-rail").innerHTML = w.rail.map((r, i) =>
      `<li${r.done ? ' class="done"' : ""}><span class="n">${r.done ? "✓" : `0${i + 1}`}</span><span><b>${esc(r.k)}</b><span class="v">${esc(r.v)}</span></span></li>`).join("");
    $("pw-more-box").hidden = !w.more.length;
    $("pw-more").innerHTML = w.more.map((m) => `<li><b>${esc(m.what)}</b>${m.worth ? `, ${esc(m.worth)}` : ""}. ${esc(m.move)}</li>`).join("");
    $("pw-soon").hidden = !w.upcoming;
    if (w.upcoming) {
      $("pw-soon-head").textContent = w.upcoming.head;
      $("pw-soon-rows").innerHTML = w.upcoming.rows.map((u) =>
        `<tr><td>${esc(u.when)}</td><td>${esc(u.payee)}${u.rose ? " <span class=\"wbar-tag\">rose</span>" : ""}</td><td class="amt">${esc(u.amount)}</td></tr>`).join("");
      $("pw-soon-note").textContent = w.upcoming.note;
    }
    $("paid-win").hidden = false;
    $("paid-win").classList.add("is-live");   // the tick pops once; the still frame is the finished one
    $("paid-win-2").hidden = false;
    return true;
  }

  async function paid(answer, id, { own = false, again = false } = {}) {
    // the server's word first (the route rides on the session), this browser's only if it has none
    const route = answer.route ?? readLS(KEY_SESSION)?.route ?? readLS(KEY_PAID)?.route ?? null;
    platform = answer.platform === "amazon" ? "amazon" : "shopify";
    // "prices" is the route of a card page opened from the typed prices the page took before 4 Dec 2026: the bank lane
    lane = answer.platform === "any" || route === "bank" || route === "prices" ? "bank" : platform;
    // the day the card was saved stays the day it was first confirmed here
    const prior = readLS(KEY_PAID);
    const savedAt = prior?.id === id && prior.at ? prior.at : Date.now();
    const kept = writeLS(KEY_PAID, { id, at: savedAt, route, ...(own ? { own: true } : {}) });
    dropLS(KEY_SESSION);
    if (kept && params.has("session_id")) history.replaceState(null, "", location.pathname);
    try { token = answer.upload_token || new URL(answer.upload_url).searchParams.get("t"); } catch { token = null; }
    const email = answer.email ? ` to ${answer.email}` : "";

    show("paid");
    $("paid-files").hidden = false;
    if (route === "tree") {
      // a distributor: setup is the owner app's three panels (01 sales, 02 bank, 03 rules), so this
      // page leads there and asks for no file here; an export this browser read goes with them (carryExport, below)
      $("paid-head").textContent = start.HEADLINES.paidTree;
      setLine("paid-line-1", answer.charged === false ? "Nothing was charged. Your card is charged once $1,000 is proven on your own numbers." : start.PAID_LINE);
      setLine("paid-line-2", "");
      for (const id of ["paid-upload", "paid-amazon", "paid-open", "paid-next"]) $(id).hidden = true;
      // on the Meet: straight into setup, with the sitting the server gave for this card page (lib/sitting.js), kept
      // in this browser for the owner app to find. Only for a card page this browser opened itself. Without one (a
      // visit hours later) the app asks for their email and sends the sign-in link, and the line says so.
      const given = own && typeof answer.sitting === "string" && /^[A-Za-z0-9_-]{60,600}$/.test(answer.sitting) ? answer.sitting : null;
      const sitting = given && seat(given) ? given : null;
      $("paid-app-line").hidden = Boolean(sitting);
      // Stripe's own message can make the business a moment before this page asks, its note not yet written, and
      // the answer then carries no sitting: in the minutes after the card is saved, it is asked once more
      const askingAgain = own && !given && !again && answer.waiting === true && Date.now() - savedAt < 5 * 60 * 1000;
      if (askingAgain) setTimeout(() => checkPayment(id, "paid", { again: true }), 1500);
      $("paid-where").textContent = "Your tree stays at hubricon.com/app. Sign in there with the email you gave at checkout.";
      // the export they read here goes with them into setup, and the line says so before the button is there to press.
      // With no sitting, and none still being asked for, nothing can be carried, so nothing of the reading is kept either.
      const carry = sitting ? await carryExport(sitting, id) : null;
      if (!sitting && !askingAgain) { await forgetCarry(); await forgetReading(); }
      setLine("paid-carry", carrySaid(carry));
      $("paid-tree").hidden = false;
      return;
    }
    $("paid-open").href = answer.upload_url || "/intake";
    $("paid-other").href = answer.upload_url || "/intake";
    if (lane === "amazon" || !token) {
      $("paid-head").textContent = lane === "bank" ? start.HEADLINES.paidBank : start.HEADLINES.paidAmazon;
      setLine("paid-line-1", `We are emailing the link${email}.`);
      setLine("paid-line-2", lane === "amazon" ? "Send two reports there, one file per month for the last 6 months."
        : lane === "bank" ? "Send your bank statement there, the last 12 months, as CSV." : "Send your Products and Orders exports there.");
      // the link is given to the card page that made the business; a card saved under an email that already had one
      // gets it in that email's own inbox, and no button here leads to an upload page
      $("paid-open").hidden = !answer.upload_url;
      $("paid-upload").hidden = true;
      $("paid-amazon").hidden = lane !== "amazon";
      await forgetReading();
      return;
    }
    const rec = await recallReading();
    if (lane === "bank") {
      // only while the server says the client is not on monthly billing yet: a revisit after
      // go-live gets the plain screen
      if (answer.waiting === true && drawWin(rec)) {
        // his own reading, read back as where we start: the win says what the two lines said
        $("paid-head").textContent = start.HEADLINES.paidCall;
        setLine("paid-line-1", "");
        setLine("paid-line-2", "");
        $("paid-next").hidden = true;
      } else {
        $("paid-head").textContent = start.HEADLINES.paidBank;
        setLine("paid-line-1", answer.charged === false ? "Send your file now. Your card is charged once $1,000 is proven on your own numbers." : `Send your file now. ${start.PAID_LINE}`);
        setLine("paid-line-2", "Every call is checked by the founder before it reaches you.");
      }
      const statement = rec?.files?.find((f) => f.kind === "bank_statement" && f.parsed?.rows);
      if (statement) carried[TYPE.bank_statement] = { name: statement.name, blob: csv(start.bankUpload(statement.parsed)), period: { period_start: statement.parsed.first, period_end: statement.parsed.last } };
      const invoiced = rec?.files?.find((f) => f.kind === "invoices" && f.parsed?.rows);
      if (invoiced) carried[TYPE.invoices] = { name: invoiced.name, blob: csv(start.invoicesUpload(invoiced.parsed)), period: { period_start: invoiced.parsed.first, period_end: invoiced.parsed.last } };
    } else {
      $("paid-head").textContent = start.HEADLINES.paidShopify;
      setLine("paid-line-1", `We are emailing your upload link${email}.`);
      setLine("paid-line-2", "Profit Brief No. 001 is written once both are in, at hubricon.com/app.");
      const products = rec?.files?.find((f) => f.kind === "shopify_products");
      if (products) carried[TYPE.shopify_products] = { name: products.name, blob: csv(products.text), period: { period_start: today() } };
    }
    $("paid-open").hidden = true;
    $("paid-upload").hidden = false;
    $("paid-amazon").hidden = true;
    $("paid-only").hidden = lane !== "bank";
    $("paid-orders-note").hidden = lane === "bank";
    moveZone("paid-zone", lane === "bank" ? "Drop your bank's CSV or your invoices here." : "Drop your Products or Orders export here.");
    // here a dropped file IS sent, and the zone says so (the free reading's promise ends at payment)
    zone("A .csv file. A file dropped here is sent to your own Hubricon upload.");
    render();
    refresh();
    timer = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 20000);
  }

  const WORD = { parsed: "Read", received: "Received", failed: "Needs a fix" };
  function status(type) {
    const card = cards[type];
    if (sent[type] === "sending") return "Sending…";
    if (card?.status) return card.status === "failed" ? `${WORD.failed}: ${card.problems?.[card.problems.length - 1]?.problem ?? "send it again"}` : WORD[card.status];
    if (sent[type] === "sent") return "Received";
    if (typeof sent[type] === "string") return sent[type];
    if (carried[type]) return "Here from your reading. Not sent yet.";
    return "Not sent yet.";
  }
  function render() {
    $("paid-rows").innerHTML = (ROWS[lane] || ROWS.shopify).map(([type, k, sub]) => `<tr><th scope="row">${esc(k)}<span class="yours-sub">${esc(sub)}</span></th><td>${esc(status(type))}</td></tr>`).join("");
    const waiting = Object.keys(carried).filter((t) => !sent[t] && !cards[t]?.status);
    $("paid-send").hidden = !waiting.length;
    $("paid-send").innerHTML = `${lane === "bank" ? "Send my files" : "Send my Products file"} <span class="arrow" aria-hidden="true">→</span>`;
  }

  async function refresh() {
    if (!token) return;
    try {
      const res = await fetch(`/api/intake?t=${encodeURIComponent(token)}`, { headers: { accept: "application/json" }, cache: "no-store" });
      if (!res.ok) return;
      const body = await res.json();
      cards = body.cards || {};
      render();
    } catch {}
  }

  async function intake(body) {
    const res = await fetch("/api/intake", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.ok) throw new Error(out.error || `The upload was refused (${res.status}).`);
    return out;
  }

  /** One file to the client's own store: register it, PUT it to its signed address, confirm it. */
  async function send(type, name, blob, period) {
    sent[type] = "sending";
    render();
    try {
      const init = await intake({ t: token, action: "init", files: [{ report_type: type, filename: name, size: blob.size, content_type: "text/csv", ...period }] });
      const target = init.files[0];
      const put = await fetch(target.signed_url, { method: "PUT", headers: { "content-type": "text/csv" }, body: blob });
      if (!put.ok) throw new Error(`The store refused the file (${put.status}). Drop it again.`);
      const done = await intake({ t: token, action: "complete", upload_ids: [target.upload_id] });
      // a bank statement or price list is read as it lands; one refused comes back with its sentence
      const no = (done.refused || []).find((r) => r.upload_id === target.upload_id);
      if (no) throw new Error(no.problem);
      if (!(done.completed || []).includes(target.upload_id)) throw new Error("The file did not arrive. Drop it again.");
      sent[type] = "sent";
      delete carried[type];
      if (!Object.keys(carried).length) await forgetReading();
    } catch (err) {
      sent[type] = `Not sent: ${err.message}`;
    }
    render();
    refresh();
  }

  async function took(picked) {
    if (!token) return;
    for (const file of picked) {
      if (file.size > MAX_BYTES) { zone(["That file is over 50 MB.", "Export a shorter date range and send each part."], "bad"); continue; }
      let text;
      try { text = await file.text(); } catch { zone([`${file.name} could not be opened.`], "bad"); continue; }
      const got = start.readExport(file.name, text);
      if (got.error) { zone([got.error, got.detail], "bad"); continue; }
      if (got.kind === "bank_statement") {
        // the rewrite, never the file as dropped: date, description (digit runs masked), amount
        zone(`${file.name}: ${start.doneLine(got.kind, got.parsed)}`, "loaded");
        await send(TYPE.bank_statement, file.name, csv(start.bankUpload(got.parsed)), { period_start: got.parsed.first, period_end: got.parsed.last });
      } else if (got.kind === "invoices") {
        // the same: the rewrite, never the file as dropped (the customer's columns stay here)
        zone(`${file.name}: ${start.doneLine(got.kind, got.parsed)}`, "loaded");
        await send(TYPE.invoices, file.name, csv(start.invoicesUpload(got.parsed)), { period_start: got.parsed.first, period_end: got.parsed.last });
      } else if (lane !== "shopify") {
        zone(["This page takes your bank's CSV and your invoices.", "Send any other file from your upload page, linked below."], "bad");
      } else if (got.kind === "shopify_products") {
        zone(`${file.name}: ${start.doneLine(got.kind, got.parsed)}`, "loaded");
        await send(TYPE.shopify_products, file.name, file, { period_start: today() });
      } else if (got.kind === "shopify_orders") {
        zone(`${file.name}: ${start.doneLine(got.kind, got.parsed)}`, "loaded");
        await send(TYPE.shopify_orders, file.name, file, { period_start: got.parsed.first, period_end: got.parsed.last });
      } else {
        zone(["This page takes your Products and Orders exports.", "Send any other file from your upload page, linked below."], "bad");
      }
    }
  }

  $("paid-send").addEventListener("click", async () => {
    for (const [type, c] of Object.entries(carried)) if (!sent[type]) await send(type, c.name, c.blob, c.period);
  });

  return { paid, took, stop: () => clearInterval(timer) };
})();
