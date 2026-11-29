// /start: one page, four states (the offer decision of 27 Nov 2026).
//   A, arrive:        drop one export.
//   B, their numbers: the file read in this browser, nothing uploaded, beside the pay button.
//   C, paid:          back from Stripe, the upload zone for their files.
//   D, not paid:      cancelled, open or expired: their numbers and the button again.
// The file is read with File.text() and priced by /lib/start.js on /lib/call.js, the reader
// /call uses. Above the marker "after payment" the only requests are the public rate card,
// the pay button and the payment check, and none carries a file; the upload is below it and
// runs only for a buyer the server has said is paid.
import * as start from "/lib/start.js";

const $ = (id) => document.getElementById(id);
const html = document.documentElement;
const params = new URLSearchParams(location.search);
const BANDS = ["arrive", "numbers", "paid", "not-paid", "stack", "objections"];
const KEY_SESSION = "hubricon_start_session";
const KEY_PAID = "hubricon_start_paid";
const DAY = 24 * 60 * 60 * 1000;

const files = {};            // kind -> { name, text, parsed }
let costShare = null;        // the one typed number, as a share of price
let pick = null;             // the product the visitor picked
let model = null;            // the reading on screen
let view = "arrive";
let paid = null;             // the server's answer for a paid session

const urlPlatform = ["shopify", "amazon"].includes(String(params.get("platform") || params.get("p") || "").toLowerCase())
  ? String(params.get("platform") || params.get("p")).toLowerCase() : null;
/** Where they sell: the file decides once one is read, else the link they came by, else Shopify. */
const platformNow = () => model?.platform ?? (files.fee_preview || files.inventory_health ? "amazon" : files.shopify_products || files.shopify_orders ? "shopify" : urlPlatform ?? "shopify");

// ------------------------------------------------------------- the rate card --
const rateCard = fetch("/ratecard.json").then((r) => (r.ok ? r.json() : Promise.reject(new Error(`rate card ${r.status}`))));
rateCard.catch(() => {});

// --------------------------------------------------------------- small pieces --
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readLS = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const dropLS = (k) => { try { localStorage.removeItem(k); } catch {} };

/** Show the bands of one view; every other band is hidden. */
function show(name, { restored = false } = {}) {
  view = name;
  const on = {
    arrive: ["arrive", "stack", "objections"],
    numbers: ["numbers", "stack", "objections"],
    paid: ["paid"],
    "not-paid": ["not-paid", restored ? "numbers" : "arrive", "stack", "objections"],
  }[name];
  for (const b of BANDS) $(b).hidden = !on.includes(b);
  html.classList.remove("returning");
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

function zone(text, kind = "") {
  drop.classList.remove("loaded", "bad");
  if (kind) drop.classList.add(kind);
  dropState.innerHTML = kind === "bad" ? `<b>${esc(text[0])}</b>${text[1] ? `<br>${esc(text[1])}` : ""}` : esc(Array.isArray(text) ? text.join(" ") : text);
}

function moveZone(slot, label) {
  $(slot).append(drop);
  dropLabel.textContent = label;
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
    try { text = await file.text(); } catch { last = { bad: [`${file.name} could not be opened.`, "Save it again as .csv or .txt and drop it here."] }; continue; }
    const got = start.readExport(file.name, text);
    if (got.error) { last = { bad: [got.error, got.detail] }; continue; }
    const kind = start.FILE_KINDS[got.kind];
    // One store at a time: a Shopify file clears the Amazon ones, and the other way round.
    for (const k of Object.keys(files)) if (start.FILE_KINDS[k].platform !== kind.platform) delete files[k];
    files[got.kind] = { name: file.name, text, parsed: got.parsed };
    if (kind.primary) pick = null;
    last = { ok: `${file.name}: ${start.doneLine(got.kind, got.parsed)}`, kind: got.kind };
  }
  drop.removeAttribute("aria-busy");
  if (last?.bad && !last.ok) zone(last.bad, "bad");
  let rc;
  try { rc = await rateCard; } catch { zone(["This page could not load its rate card.", "Reload and drop the file again."], "bad"); return; }
  if (!files.shopify_products && !files.fee_preview) {
    if (last?.ok) zone(`${last.ok}. ${files.shopify_orders ? "Now drop your Products export." : "Now drop your Fee Preview report."}`, "loaded");
    return;
  }
  if (last?.ok) zone(last.ok, "loaded");
  draw(rc);
  if ($("numbers").hidden) {
    show(view === "not-paid" ? "not-paid" : "numbers", { restored: true });
    $(view === "not-paid" ? "not-paid" : "numbers").scrollIntoView({ block: "start" });
  }
}

// ------------------------------------------------------------ their numbers --
function draw(rc) {
  model = start.readingModel(rc, files, { costShare, pick });
  if (!model) return;
  pick = model.pick;
  $("numbers-head").textContent = model.headline;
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
  $("maths-table").innerHTML = model.table.rows.length
    ? `<thead><tr>${model.table.head.map((h, i) => `<th${i ? ' class="num"' : ""}>${esc(h)}</th>`).join("")}</tr></thead>`
      + `<tbody>${model.table.rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="num"' : ""}>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>`
    : "";
  $("maths").hidden = !model.table.rows.length;

  const more = model.platform === "shopify"
    ? (files.shopify_orders ? "Drop a newer export here to read it instead." : "Add your Orders export here to see a month.")
    : (files.inventory_health ? "Drop a newer report here to read it instead." : "Add Manage Inventory Health here to see the monthly fees.");
  if (view !== "paid") moveZone("numbers-zone", more);
}

$("pick").addEventListener("change", () => { pick = $("pick").value; rateCard.then(draw).catch(() => {}); });
$("cost").addEventListener("input", () => {
  const v = parseFloat($("cost").value);
  costShare = Number.isFinite(v) && v >= 1 && v <= 95 ? v / 100 : null;
  rateCard.then(draw).catch(() => {});
});

// ------------------------------------------------------- keeping the reading --
// Written only when the visitor goes to the card page, so their numbers are here when
// they come back (the line beside the button says so); kept a day at most, then deleted.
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
      files: Object.entries(files).map(([kind, f]) => ({ kind, name: f.name, text: f.text })),
      costShare, pick, platform: platformNow(), saved_at: Date.now(),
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

/** Put a kept reading back on the page: the same files, the same typed number, the same product. */
async function restore(rec) {
  if (!rec) return false;
  for (const f of rec.files || []) {
    const got = start.readExport(f.name, f.text);
    if (got.kind) files[got.kind] = { name: f.name, text: f.text, parsed: got.parsed };
  }
  if (!files.shopify_products && !files.fee_preview) return false;
  costShare = rec.costShare ?? null;
  pick = rec.pick ?? null;
  if (costShare != null) $("cost").value = String(Math.round(costShare * 1000) / 10);
  try { draw(await rateCard); } catch { return false; }
  zone(`${files.shopify_products?.name || files.fee_preview?.name}: kept in this browser from your reading`, "loaded");
  return true;
}

// ----------------------------------------------------------- the pay button --
const pay = $("pay");
const PAY_LABEL = pay.innerHTML;

pay.addEventListener("click", async () => {
  if (pay.disabled) return;
  pay.disabled = true;
  pay.setAttribute("aria-busy", "true");
  pay.textContent = "Opening the card page…";
  setLine("pay-msg", "");
  const back = () => { pay.disabled = false; pay.removeAttribute("aria-busy"); pay.innerHTML = PAY_LABEL; };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  let res, body;
  try {
    res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ platform: platformNow(), from: "/start" }),
      signal: ctl.signal,
    });
    body = await res.json().catch(() => ({}));
  } catch {
    clearTimeout(timer);
    back();
    return setLine("pay-msg", "The card page did not open. Nothing was charged. Press the button again.");
  }
  clearTimeout(timer);
  if (res.status === 503) {
    pay.hidden = true;
    $("pay-off").hidden = false;
    return;
  }
  if (!res.ok || !body.url) {
    back();
    return setLine("pay-msg", body.message || "The card page did not open. Nothing was charged. Press the button again.");
  }
  writeLS(KEY_SESSION, { id: body.session_id, at: Date.now() });
  await keepReading();
  location.assign(body.url);
});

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
  show("not-paid", { restored });
  $("np-head").textContent = status === "expired" ? start.HEADLINES.expired : start.HEADLINES.open;
  $("np-line").textContent = status === "expired"
    ? (restored ? "No charge was made. Your numbers are still here." : "No charge was made. Drop your file again.")
    : (restored ? "Your numbers and the button are still here." : "Drop your file again to see your numbers.");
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
  show("not-paid", { restored });
  $("np-head").textContent = start.HEADLINES.left;
  $("np-line").textContent = restored ? "Your numbers and the button are still here." : "Drop your file again to see your numbers.";
}

$("forget").addEventListener("click", async () => {
  dropLS(KEY_PAID); dropLS(KEY_SESSION);
  await forgetReading();
  location.replace(location.pathname);
});

// ---------------------------------------------------------------- the start --
async function begin() {
  if (urlPlatform === "amazon") { $("steps-amazon").open = true; $("steps-shopify").open = false; }
  const fromAddress = params.get("session_id");
  const keptPaid = readLS(KEY_PAID);
  const keptSession = readLS(KEY_SESSION);
  const id = fromAddress || keptPaid?.id || keptSession?.id || null;
  const from = fromAddress ? "address" : keptPaid?.id ? "paid" : keptSession?.id ? "stored" : null;
  if (id) return checkPayment(id, from);
  if (params.get("cancelled") === "1") return leftCardPage();
  await recallReading();   // deletes a kept reading older than a day; shows nothing
  show("arrive");
}
// once this module has finished loading, so every part of it below exists
queueMicrotask(begin);

// ============================================================================
// ---- after payment ----
// Everything below runs only once GET /api/checkout-session has answered "paid" for this
// browser's session: the upload of the files they drop here, to their own upload link.
const afterPayment = (() => {
  let token = null, platform = "shopify", carried = null;
  const sent = {};        // report type -> "sending" | "sent" | an error sentence
  let cards = {};         // the server's word on each file, from GET /api/intake
  let timer = null;
  const TYPE = { shopify_products: "shopify_products", shopify_orders: "shopify_orders" };
  const MAX_BYTES = 52428800;
  const today = () => new Date().toLocaleDateString("en-CA");

  async function paid(answer, id) {
    platform = answer.platform === "amazon" ? "amazon" : "shopify";
    const kept = writeLS(KEY_PAID, { id, at: Date.now() });
    dropLS(KEY_SESSION);
    if (kept && params.has("session_id")) history.replaceState(null, "", location.pathname);
    try { token = answer.upload_token || new URL(answer.upload_url).searchParams.get("t"); } catch { token = null; }
    const email = answer.email ? ` to ${answer.email}` : "";

    show("paid");
    $("paid-files").hidden = false;
    $("paid-open").href = answer.upload_url || "/intake";
    $("paid-other").href = answer.upload_url || "/intake";
    if (platform === "amazon" || !token) {
      $("paid-head").textContent = start.HEADLINES.paidAmazon;
      setLine("paid-line-1", `We are emailing the link${email}.`);
      setLine("paid-line-2", platform === "amazon" ? "Send two reports there, one file per month for the last 6 months." : "Send your Products and Orders exports there.");
      $("paid-open").hidden = false;
      $("paid-upload").hidden = true;
      $("paid-amazon").hidden = platform !== "amazon";
      await forgetReading();
      return;
    }
    $("paid-head").textContent = start.HEADLINES.paidShopify;
    setLine("paid-line-1", `We are emailing your upload link${email}.`);
    setLine("paid-line-2", "Profit Brief No. 001 is written once both are in, at hubricon.com/portal.");
    $("paid-open").hidden = true;
    $("paid-upload").hidden = false;
    $("paid-amazon").hidden = true;
    moveZone("paid-zone", "Drop your Products or Orders export here.");
    // here a dropped file IS sent, and the zone says so (the free reading's promise ends at payment)
    zone("A .csv file. A file dropped here is sent to your own Hubricon upload.");
    const rec = await recallReading();
    const products = rec?.files?.find((f) => f.kind === "shopify_products");
    carried = products ? { name: products.name, text: products.text } : null;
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
    if (type === TYPE.shopify_products && carried) return "Here from your reading. Not sent yet.";
    return "Not sent yet.";
  }
  function render() {
    $("paid-products").textContent = status(TYPE.shopify_products);
    $("paid-orders").textContent = status(TYPE.shopify_orders);
    const offer = carried && !sent[TYPE.shopify_products] && !cards[TYPE.shopify_products]?.status;
    $("paid-send").hidden = !offer;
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
      if (!(done.completed || []).includes(target.upload_id)) throw new Error("The file did not arrive. Drop it again.");
      sent[type] = "sent";
      if (type === TYPE.shopify_products) { carried = null; await forgetReading(); }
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
      if (got.kind === "shopify_products") {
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

  $("paid-send").addEventListener("click", () => {
    if (!carried) return;
    send(TYPE.shopify_products, carried.name, new Blob([carried.text], { type: "text/csv" }), { period_start: today() });
  });

  return { paid, took, stop: () => clearInterval(timer) };
})();
