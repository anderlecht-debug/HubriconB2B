// /book (docs/build/SPEC.md section 14.3, task 10a). The open times are The Audience's stepping stones;
// the invoice export is read here, in this browser (lib/importer.js, lib/firstrun.js), and only the
// figures Hubris computes from it are sent with the booking (lib/book.js keptOf). Under the first-run bar
// the page says the honest note and takes no booking.
import { HONEST_NOTE, KINDS, bookTimes, clears, keptOf, stonesOf } from "/lib/book.js";
import { importInvoices } from "/lib/importer.js";
import { firstRun } from "/lib/firstrun.js";
import { drawPath } from "/lib/tree.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const usd = (cents) => `$${Math.floor(cents / 100).toLocaleString("en-US")}`;
const form = $("#book");
const PATH_STONES = 4;
let times = bookTimes(new Date()), picked = null, kept = null;

function drawTimes() {
  const width = Math.round(Math.min(1040, $("#bk-path").clientWidth || innerWidth - 32));
  const phone = width <= 600;
  // the path draws the soonest few, as The Audience does; the list under it has them all
  $("#bk-path").innerHTML = times.length ? drawPath(stonesOf(times.slice(0, phone ? 3 : PATH_STONES)), { width, height: phone ? 340 : 440, phone }) : "";
  for (const g of document.querySelectorAll(".au-stone")) g.classList.toggle("is-lit", g.dataset.booking === picked);
  const list = $("#bk-times");
  const legend = list.querySelector("legend").outerHTML;
  list.innerHTML = legend + (times.length
    ? times.map((t) => `<label class="bk-time"><input type="radio" name="at" value="${esc(t.at)}"${t.at === picked ? " checked" : ""}> <span>${esc(t.day)} · ${esc(t.when)}</span></label>`).join("")
    : `<p class="cta-note">No open times in the next few days. Come back tomorrow for new ones.</p>`);
}
function pick(at) { picked = at; drawTimes(); }

$("#bk-path").addEventListener("click", (e) => { const g = e.target.closest(".au-stone"); if (g) pick(g.dataset.booking); });
$("#bk-path").addEventListener("keydown", (e) => { const g = e.target.closest(".au-stone"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(g.dataset.booking); } });
$("#bk-times").addEventListener("change", (e) => { if (e.target.name === "at") pick(e.target.value); });
addEventListener("resize", () => drawTimes());

function found(r) {
  const top = r.finds.slice(0, 3).map((f) => `<li class="bk-find"><span class="fig-k">${esc(KINDS[f.kind] ?? f.kind.toUpperCase())}</span>`
    + `<b class="bk-who">${esc(f.who)}</b><span class="bk-why">${esc(f.detail)}</span><span class="money bk-range">${usd(f.worth.low)} to ${usd(f.worth.high)}</span></li>`).join("");
  return `<p class="fig-k">WHAT HUBRIS FOUND IN YOUR FILE</p>`
    + `<p class="bk-total"><span class="money">${usd(r.total.low)} to ${usd(r.total.high)} a year</span></p>`
    + `<p class="cta-note">An estimate, from the lines of the file you just dropped. I'll walk you through it on the call.</p>`
    + (r.waiting ? `<p>${esc(r.waiting.says)}</p>` : "")
    + `<ol class="bk-finds">${top}</ol>`;
}

async function read(file) {
  const state = $("#bk-file-state");
  $("#bk-drop").classList.add("loaded");
  $("#bk-file-label").textContent = file.name;
  state.textContent = "Reading your invoices…";
  const text = await file.text();
  const got = importInvoices(text);
  const box = $("#bk-found");
  if (got.ask) { kept = null; box.hidden = false; box.innerHTML = `<p>${esc(got.ask)}</p>`; state.textContent = "Not read yet."; return; }
  state.textContent = `Reading your invoices: ${got.rows.length.toLocaleString("en-US")} lines.`;
  const r = firstRun(got.rows, { file: file.name });
  kept = keptOf(r);
  box.hidden = false;
  if (!clears(kept)) {
    // under the bar: the honest note, and no booking
    box.innerHTML = `<p class="lede">${esc(HONEST_NOTE)}</p>`;
    $("#bk-rest").hidden = true;
    return;
  }
  $("#bk-rest").hidden = false;
  box.innerHTML = found(r);
}
$("#bk-file").addEventListener("change", (e) => { const f = e.target.files?.[0]; if (f) read(f); });
for (const ev of ["dragover", "dragenter"]) $("#bk-drop").addEventListener(ev, (e) => { e.preventDefault(); $("#bk-drop").classList.add("over"); });
for (const ev of ["dragleave", "drop"]) $("#bk-drop").addEventListener(ev, () => $("#bk-drop").classList.remove("over"));
$("#bk-drop").addEventListener("drop", (e) => { e.preventDefault(); const f = e.dataTransfer?.files?.[0]; if (f) read(f); });

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const said = $("#bk-said");
  if (!picked) { said.textContent = "Pick a time first."; return; }
  if (!kept) { said.textContent = "Drop your invoice export first, so I have your numbers before the call."; return; }
  const d = new FormData(form);
  const body = { at: picked, figures: kept, accounts: Number(d.get("accounts")), tools: d.get("tools"), first: d.get("first"), business: d.get("business"),
    city: d.get("city"), email: d.get("email"), phone: d.get("phone"), okToText: d.get("okToText") === "on", website: d.get("website"),
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
  $("#bk-submit").disabled = true;
  said.textContent = "Booking…";
  let res, data = {};
  try { res = await fetch("/api/book", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); data = await res.json(); }
  catch { res = { status: 0 }; }
  $("#bk-submit").disabled = false;
  if (res.status !== 200) {
    said.textContent = data.say ?? "That didn't go through. Try again in a minute.";
    if (data.times) { times = data.times; picked = null; drawTimes(); }
    return;
  }
  const b = data.booked;
  form.hidden = true;
  $("#bk-done").hidden = false;
  $("#bk-done-h").textContent = `Booked: ${b.label ?? new Date(b.at).toLocaleString()}.`;
  $("#bk-done-line").textContent = `I'll send the Google Meet invite to ${body.email}, and I'll have your numbers open when we start.`;
  $("#bk-ics").href = URL.createObjectURL(new Blob([b.ics], { type: "text/calendar" }));
  $("#bk-done").scrollIntoView({ block: "start" });
});

drawTimes();
