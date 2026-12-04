// /start: one page, four states (the offer decisions of 27 and 29 Nov 2026: the referee).
//   A, arrive:        drop the invoice export (or a bank's CSV, or a Shopify or Amazon export), or type five numbers.
//   F, found:         a distributor's invoice export, read here (section 14.2, lib/found.js): the total, the
//                     cost of waiting, the three biggest finds, their tree, "Save my card" or "Walk me through it".
//   B, their numbers: read in this browser, nothing uploaded, beside the pay button. Typed
//                     numbers appear under the form as they are typed.
//   C, card saved:    back from Stripe: send the files.
//   D, not paid:      cancelled, open or expired: their numbers and the button again.
// A file is read with File.text(): a bank statement or invoices by /lib/bank.js, a store's export
// by /lib/call.js, all through /lib/start.js. A bank file or invoices are kept only as lib/bank.js
// read them (dates, masked descriptions, amounts), never as dropped. Above the marker "after
// payment" the requests are the public rate card, the pay button, the payment check, and since 4 Dec 2026
// (section 14.2) the invoice result's two notes to /api/book: the figures Hubris found, so Hagen hears of a
// drop at once (with the Meet's token, as it came, when the page was opened from a Meet's own file link, so
// the figures land on that Meet's demo), and a Meet when the visitor books one. None carries a file, a row or a typed price; the
// upload is below it and runs only for a buyer the server has said is paid, and a bank file or invoices go
// up only as lib/bank.js's rewrite.
import * as start from "/lib/start.js";
import { dropNotice, foundModel, linesOf } from "/lib/found.js";
import { bookTimes } from "/lib/book.js";
import { treeFrom } from "/lib/tree_data.js";
import { drawTapestry } from "/lib/tree.js";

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
let pricesM = null;          // the typed numbers, sized
let rcNow = null;            // the rate card, once loaded (a store's reading needs it)
let view = "arrive";

const urlPlatform = ["shopify", "amazon"].includes(String(params.get("platform") || params.get("p") || "").toLowerCase())
  ? String(params.get("platform") || params.get("p")).toLowerCase() : null;
const urlKind = String(params.get("kind") || "").toLowerCase();
/** Where they sell: the file decides once one is read, else the link they came by, else Shopify. */
const platformNow = () => model?.platform ?? (files.fee_preview || files.inventory_health ? "amazon" : files.shopify_products || files.shopify_orders ? "shopify" : urlPlatform ?? "shopify");
/** What the page has read: a bank statement, a store's export, or only typed numbers. */
const routeNow = () => (files.bank_statement || files.invoices || files.invoice_lines ? "bank"
  : files.shopify_products || files.shopify_orders || files.fee_preview || files.inventory_health ? platformNow()
  : pricesM ? "prices" : null);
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
const table = (head, rows) => `<thead><tr>${head.map((h, i) => `<th${i ? ' class="num"' : ""}>${esc(h)}</th>`).join("")}</tr></thead>`
  + `<tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="num"' : ""}>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>`;
const facts = (list) => list.map((f) => `<tr><th scope="row">${esc(f.k)}</th><td>${esc(f.v)}<span class="yours-sub">${esc(f.sub ?? f.source)}</span></td></tr>`).join("");

/**
 * Show the bands of one view; every other band is hidden. Typed numbers show under the first
 * screen as they are typed; a file read replaces the first screen with its numbers.
 */
function show(name) {
  view = name;
  const on = {
    arrive: ["arrive", ...(pricesM ? ["numbers"] : [])],
    found: ["found"],
    numbers: ["numbers"],
    paid: ["paid"],
    "not-paid": ["not-paid", ...(fileRead() ? ["numbers"] : ["arrive", ...(pricesM ? ["numbers"] : [])])],
  }[name];
  if (name !== "paid") on.push("stack", "objections");
  for (const b of BANDS) $(b).hidden = !on.includes(b);
  html.classList.remove("returning");
  place();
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
const pricesZone = $("prices-zone");
const ARRIVE_LABEL = dropLabel.textContent;
const PRICES_HEAD = $("prices-h").textContent;

function zone(text, kind = "") {
  drop.classList.remove("loaded", "bad");
  if (kind) drop.classList.add(kind);
  dropState.innerHTML = kind === "bad" ? `<b>${esc(text[0])}</b>${text[1] ? `<br>${esc(text[1])}` : ""}` : esc(Array.isArray(text) ? text.join(" ") : text);
}

function moveZone(slot, label) {
  $(slot).append(drop);
  dropLabel.textContent = label;
}

/** The drop zone and the five-numbers form sit on the first screen while it shows, else under the numbers. */
function place() {
  if (view === "paid") return;
  const first = !$("arrive").hidden;
  const slot = view === "found" ? "found-zone" : first ? "arrive-zone" : "numbers-zone";
  if (drop.parentElement.id !== slot) $(slot).prepend(drop);
  dropLabel.textContent = view === "found" ? "Drop a newer export here to read it instead."
    : first ? ARRIVE_LABEL
    : files.bank_statement && !files.invoices ? "Drop your invoices here too, or a newer statement."
    : files.invoices && !files.bank_statement ? "Drop your bank's CSV here too, or newer invoices."
    : files.bank_statement ? "Drop a newer statement or newer invoices here."
    : model?.platform === "shopify" ? (files.shopify_orders ? "Drop a newer export here to read it instead." : "Add your Orders export here to see a month.")
    : model?.platform === "amazon" ? (files.inventory_health ? "Drop a newer report here to read it instead." : "Add Manage Inventory Health here to see the monthly fees.")
    : ARRIVE_LABEL;
  const formSlot = first ? "arrive-prices" : "numbers-prices";
  if (pricesZone.parentElement.id !== formSlot) $(formSlot).append(pricesZone);
  $("prices-h").textContent = first ? PRICES_HEAD : "Your prices: type five numbers.";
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
  readFiles(picked);
}

// ------------------------------------------------------------ reading files --
/** Read each dropped file here, in this browser. A new main file replaces the old one. */
async function readFiles(picked) {
  drop.setAttribute("aria-busy", "true");
  let last = null;
  for (const file of picked) {
    zone(`Reading ${file.name}…`);
    let text;
    try { text = await file.text(); } catch { last = { bad: [`${file.name} could not be opened.`, "Save it again as .csv and drop it here."] }; continue; }
    const got = start.readExport(file.name, text);
    if (got.error) { last = { bad: got.ask ? [got.ask] : [got.error, got.detail] }; continue; }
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
    zone(start.doneLine("invoice_lines", files.invoice_lines.parsed), "loaded");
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
  return `<li class="fd-find"><span class="fig-k">${esc(x.tag)}</span><b class="fd-who">${esc(x.who)}</b><span class="fd-why">${esc(x.why)}</span>`
    + `<span class="money fd-range">${esc(x.range)}</span>`
    + `<details class="fd-lines"><summary>Show the lines</summary>${lineTable(linesOf(rows, x.lines))}</details></li>`;
}
function drawFound() {
  const f = files.invoice_lines;
  const rows = f.parsed.rows;
  foundM = foundModel(rows, { file: f.name });
  $("found-total").textContent = foundM.total;
  $("found-under").textContent = foundM.under;
  $("found-wait").hidden = !foundM.waiting;
  $("found-wait").textContent = foundM.waiting ?? "";
  // under the bar: the honest note, and nothing after it
  $("found-note").hidden = foundM.clears;
  $("found-note").textContent = foundM.note ?? "";
  for (const el of document.querySelectorAll("#found .fd-band, #found-more")) el.hidden = !foundM.clears;
  if (!foundM.clears) return;
  $("found-top").innerHTML = foundM.top.map((x) => findRow(x, rows)).join("");
  $("found-all").hidden = !foundM.rest.length;
  $("found-all-k").textContent = `See all ${foundM.count}`;
  $("found-rest").innerHTML = foundM.rest.map((x) => findRow(x, rows)).join("");
  // their own tree, from this file, at the far level
  try {
    const tree = treeFrom({ rows, setup: { business: "Your business" }, files: { invoices: f.name } });
    const phone = innerWidth <= 640;
    $("found-tree").innerHTML = drawTapestry(tree, { level: "far", width: phone ? 390 : 880, height: phone ? 560 : 600, phone });
  } catch { $("found-tree").closest("figure").hidden = true; }
}
/** Hagen hears of the drop at once: the figures only, and the number only with the box ticked. */
function tellHagen() {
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

// ------------------------------------------------------------ the five numbers --
function readForm() {
  const jobs = [];
  for (let i = 1; i <= start.MAX_JOBS; i++) jobs.push({ name: $(`job-${i}`).value, price: $(`price-${i}`).value, perMonth: $(`count-${i}`).value });
  return { jobs, share: $("share").value };
}
function fillForm(input) {
  (input?.jobs || []).slice(0, start.MAX_JOBS).forEach((j, i) => {
    $(`job-${i + 1}`).value = j.name ?? "";
    $(`price-${i + 1}`).value = j.price ?? "";
    $(`count-${i + 1}`).value = j.perMonth ?? "";
  });
  $("share").value = input?.share ?? "";
  if ((input?.jobs || []).slice(2).some((j) => j.price || j.perMonth || j.name)) { $("more-jobs").hidden = false; $("add-job").hidden = true; }
}

pricesZone.addEventListener("input", () => {
  const had = Boolean(pricesM);
  draw();
  if (Boolean(pricesM) !== had && view !== "numbers") show(view);
});
$("add-job").addEventListener("click", () => { $("more-jobs").hidden = false; $("add-job").hidden = true; $("job-3").focus(); });

// ------------------------------------------------------------ their numbers --
let foldsFor = null;          // the files the folds were drawn for, so typing never closes them
function draw() {
  bankM = files.bank_statement ? start.bankModel(files.bank_statement) : null;
  invM = files.invoices ? start.invoicesModel(files.invoices) : null;
  model = !bankM && !invM && rcNow && (files.shopify_products || files.fee_preview) ? start.readingModel(rcNow, files, { costShare, pick }) : null;
  if (model) pick = model.pick;
  pricesM = start.pricesModel(readForm());

  const head = bankM ? bankM.headline : invM ? invM.headline : model ? model.headline : start.HEADLINES.prices;
  // the money word in the five numbers' headline is the copy's one blue word
  $("numbers-head").innerHTML = head === start.HEADLINES.prices ? esc(head).replace(/ keep\.$/, ' <span class="money">keep</span>.') : esc(head);
  $("numbers-line").textContent = bankM ? start.LINES.bank : invM ? start.LINES.invoices : model ? start.LINES.store : start.LINES.prices;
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

  // the typed numbers
  $("prices").hidden = !pricesM;
  $("prices-live").textContent = pricesM ? `${pricesM.revenueLine} ${pricesM.raiseLine}` : "";
  if (pricesM) {
    $("prices-revenue").textContent = pricesM.revenueLine;
    $("prices-raise").textContent = pricesM.raiseLine;
    $("prices-facts").innerHTML = facts(pricesM.facts);
    $("prices-table").innerHTML = table(pricesM.table.head, pricesM.table.rows);
    $("prices-note").textContent = pricesM.note;
  }

  // the first calls
  const calls = start.firstMoves({ bank: bankM, prices: pricesM, invoices: invM });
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
const IDB = { name: "hubricon-start", store: "reading", key: "current" };
function idb() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(IDB.name, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(IDB.store);
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
    setTimeout(() => reject(new Error("storage timed out")), 2000);
  });
}
async function idbDo(mode, act) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB.store, mode);
    const req = act(tx.objectStore(IDB.store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
  });
}
async function keepReading() {
  try {
    await idbDo("readwrite", (s) => s.put({
      files: Object.entries(files).map(([kind, f]) => (READ_ONLY.has(kind) ? { kind, name: f.name, parsed: f.parsed } : { kind, name: f.name, text: f.text })),
      prices: readForm(), costShare, pick, platform: platformNow(), route: routeNow(), saved_at: Date.now(),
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

/** Put a kept reading back on the page: the same files, the same typed numbers, the same product. */
async function restore(rec) {
  if (!rec) return false;
  for (const f of rec.files || []) {
    if (READ_ONLY.has(f.kind) && f.parsed?.rows) { files[f.kind] = { name: f.name, parsed: f.parsed }; continue; }
    const got = start.readExport(f.name, f.text ?? "");
    if (got.kind && !READ_ONLY.has(got.kind)) files[got.kind] = { name: f.name, text: f.text, parsed: got.parsed };
  }
  if (rec.prices) fillForm(rec.prices);
  costShare = rec.costShare ?? null;
  pick = rec.pick ?? null;
  if (costShare != null) $("cost").value = String(Math.round(costShare * 1000) / 10);
  if (files.shopify_products || files.fee_preview) { try { rcNow = await rateCard; } catch { return false; } }
  draw();
  if (!fileRead() && !pricesM) return false;
  const main = files.bank_statement?.name || files.invoices?.name || files.shopify_products?.name || files.fee_preview?.name;
  if (main) zone(`${main}: kept in this browser from your reading`, "loaded");
  return true;
}

// ----------------------------------------------------------- the pay button --
const pay = $("pay");

/** The card page, from the pay button or from the invoice result's "Save my card": the same request either way. */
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
      // the route this page read: a bank statement, typed prices, or the store a file came from
      body: JSON.stringify({ platform: routeNow() ?? platformNow(), from: "/start" }),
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
    return;
  }
  if (!res.ok || !body.url) {
    back();
    return setLine(msg, body.message || "The card page did not open. Nothing was charged. Press the button again.");
  }
  writeLS(KEY_SESSION, { id: body.session_id, at: Date.now(), route: routeNow() });
  await keepReading();
  location.assign(body.url);
}
pay.addEventListener("click", () => checkout(pay, { msg: "pay-msg", off: "pay-off" }));
$("found-card").addEventListener("click", () => checkout($("found-card"), { msg: "found-msg", off: "found-off" }));

// ------------------------------------------------------- back from the card --
/** The server's word on one Checkout Session, asked until it is final. */
async function checkPayment(id, from) {
  const began = Date.now();
  for (;;) {
    let res, body;
    try {
      res = await fetch(`/api/checkout-session?session_id=${encodeURIComponent(id)}`, { headers: { accept: "application/json" }, cache: "no-store" });
      body = await res.json().catch(() => ({}));
    } catch {
      res = null;
    }
    if (res && res.status === 404) return notFound(from);
    if (res && res.ok && body.status === "paid") return afterPayment.paid(body, id);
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
  dropLS(KEY_PAID); dropLS(KEY_SESSION);
  await forgetReading();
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
  const TYPE = { shopify_products: "shopify_products", shopify_orders: "shopify_orders", bank_statement: "bank_statement", price_list: "price_list", invoices: "invoices" };
  const ROWS = {
    shopify: [
      [TYPE.shopify_products, "1. Products", "The export you already have."],
      [TYPE.shopify_orders, "2. Orders, last 6 months", "Orders, Export, Orders by date, set the range, Plain CSV file, Export orders. Shopify emails this one."],
    ],
    bank: [
      [TYPE.bank_statement, "1. Bank statement", "Last 12 months, CSV."],
      [TYPE.invoices, "2. Invoices, optional", "Your invoicing software's export, last 12 months, CSV."],
      [TYPE.price_list, "3. Your five numbers, optional", "Typed on this page."],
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
        prices: rec?.prices ? start.pricesModel(rec.prices) : null,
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

  async function paid(answer, id) {
    // the server's word first (the route rides on the session), this browser's only if it has none
    const route = answer.route ?? readLS(KEY_SESSION)?.route ?? readLS(KEY_PAID)?.route ?? null;
    platform = answer.platform === "amazon" ? "amazon" : "shopify";
    lane = answer.platform === "any" || route === "bank" || route === "prices" ? "bank" : platform;
    // the day the card was saved stays the day it was first confirmed here
    const prior = readLS(KEY_PAID);
    const savedAt = prior?.id === id && prior.at ? prior.at : Date.now();
    const kept = writeLS(KEY_PAID, { id, at: savedAt, route });
    dropLS(KEY_SESSION);
    if (kept && params.has("session_id")) history.replaceState(null, "", location.pathname);
    try { token = answer.upload_token || new URL(answer.upload_url).searchParams.get("t"); } catch { token = null; }
    const email = answer.email ? ` to ${answer.email}` : "";

    show("paid");
    $("paid-files").hidden = false;
    $("paid-open").href = answer.upload_url || "/intake";
    $("paid-other").href = answer.upload_url || "/intake";
    if (lane === "amazon" || !token) {
      $("paid-head").textContent = lane === "bank" ? start.HEADLINES.paidBank : start.HEADLINES.paidAmazon;
      setLine("paid-line-1", `We are emailing the link${email}.`);
      setLine("paid-line-2", lane === "amazon" ? "Send two reports there, one file per month for the last 6 months."
        : lane === "bank" ? "Send your bank statement there, the last 12 months, as CSV." : "Send your Products and Orders exports there.");
      $("paid-open").hidden = false;
      $("paid-upload").hidden = true;
      $("paid-amazon").hidden = lane !== "amazon";
      await forgetReading();
      return;
    }
    const rec = await recallReading();
    if (lane === "bank") {
      // only while the server says nothing is charged and the client still waits for its first
      // call: a revisit after go-live, or a checkout that charged, gets the plain screen
      if (answer.charged === false && answer.waiting === true && drawWin(rec)) {
        // his own reading, read back as where we start: the win says what the two lines said
        $("paid-head").textContent = start.HEADLINES.paidCall;
        setLine("paid-line-1", "");
        setLine("paid-line-2", "");
        $("paid-next").hidden = true;
      } else {
        $("paid-head").textContent = start.HEADLINES.paidBank;
        setLine("paid-line-1", "Send your file now. Your card is charged once $1,000 is proven on your own numbers.");
        setLine("paid-line-2", "Every call is checked by the founder before it reaches you.");
      }
      const statement = rec?.files?.find((f) => f.kind === "bank_statement" && f.parsed?.rows);
      if (statement) carried[TYPE.bank_statement] = { name: statement.name, blob: csv(start.bankUpload(statement.parsed)), period: { period_start: statement.parsed.first, period_end: statement.parsed.last } };
      const invoiced = rec?.files?.find((f) => f.kind === "invoices" && f.parsed?.rows);
      if (invoiced) carried[TYPE.invoices] = { name: invoiced.name, blob: csv(start.invoicesUpload(invoiced.parsed)), period: { period_start: invoiced.parsed.first, period_end: invoiced.parsed.last } };
      if (rec?.prices && start.readPrices(rec.prices).jobs.length) carried[TYPE.price_list] = { name: "five-numbers.csv", blob: csv(start.pricesCsv(rec.prices)), period: { period_start: today() } };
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
    if (carried[type]) return type === TYPE.price_list ? "Here from this page. Not sent yet." : "Here from your reading. Not sent yet.";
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
