// /book (docs/build/SPEC.md section 14.3, task 10a; rebuilt 2026-12-08 as a scheduler: the host and a summary of
// the booking on the left, the next five weekdays with their dates on the right). The invoice export is read here,
// in this browser (lib/importer.js, lib/firstrun.js), and only the figures Hubris computes from it are sent with the
// booking (lib/book.js keptOf). Under the first-run bar the page says the honest note and takes no booking.
import { HONEST_NOTE, KINDS, PAGE_TIMES, bookTimes, clears, keptOf } from "/lib/book.js";
import { importInvoices } from "/lib/importer.js";
import { firstRun } from "/lib/firstrun.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const usd = (cents) => `$${Math.floor(cents / 100).toLocaleString("en-US")}`;
// a find's range on this page, rounded down to the hundred like the total above it is rounded: the figures stay
// firstRun's, only fewer digits are shown
const usd100 = (cents) => `$${(Math.floor(cents / 10000) * 100).toLocaleString("en-US")}`;
const form = $("#book");
const CENTRAL = "America/Chicago";
// the visitor's own zone: a time reads in it, with Central beside it when the two differ
const ZONE = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || CENTRAL; } catch { return CENTRAL; } })();
const OWN = ZONE !== CENTRAL && new Intl.DateTimeFormat("en-US", { timeZone: ZONE, timeZoneName: "short" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value;
const clock = (at, tz) => new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(at));
const said = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

let times = bookTimes(new Date(), { max: PAGE_TIMES }), day = null, picked = null, kept = null, lines = 0, fileName = "", run = null;
// the day strip opens on the first day, drawn as shown, not chosen, until a day or a time is picked
let chose = false;
// the accounts Hubris counted in the last file read, 0 before one: the answer is the count until they change it
let counted = 0;
// a link mailed from a phone carries the time picked there (?at=); it is picked again here while it is still open
const asked = new URLSearchParams(location.search).get("at");
const wanted = asked && times.find((t) => t.at === asked);
let gone = Boolean(asked && !wanted);
if (wanted) { picked = wanted.at; day = wanted.dayKey; chose = true; }

if (OWN) { $("#bk-zone").textContent = `Times in your zone (${OWN}), Central beside them`; $("#bk-time-tag").textContent = `Your time, ${OWN}`; }

function days() {
  const seen = new Map();
  for (const t of times) if (!seen.has(t.dayKey)) seen.set(t.dayKey, { key: t.dayKey, date: t.date, n: 0 });
  for (const t of times) seen.get(t.dayKey).n++;
  // five days in the strip: a part day today, then the weekdays after it
  return [...seen.values()].slice(0, 5);
}
const pickedTime = () => times.find((t) => t.at === picked);
const timeSaid = (p) => `${p.date}, ${OWN ? clock(p.at, ZONE) : p.when}`;

// What is still needed to book, in the page's order: the time, the file, then the questions left empty
const ASKED = [["first", "first name"], ["business", "business"], ["email", "email"], ["accounts", "accounts"], ["tools", "tools"]];
function missing() {
  const out = [];
  if (!picked) out.push(["time", "a time"]);
  if (!kept) out.push(["file", "your invoice export"]);
  for (const [name, words] of ASKED) {
    const el = form.elements.namedItem(name);
    if (!String(el.value).trim() || (name === "email" && !el.checkValidity())) out.push([name, words]);
  }
  return out;
}
// every missing thing is named, in the page's order: "a time, your invoice export, first name and email"
// "ACCOUNT SLIPPING" reads as "Account slipping"
const kindSaid = (k) => { const w = (KINDS[k] ?? k).toLowerCase(); return w.charAt(0).toUpperCase() + w.slice(1); };
const listed = (xs) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** Both buttons and the summary say the same thing: what is left, or the time they book. */
function state() {
  const p = pickedTime(), left = missing();
  const book = p ? `<span>Book<span class="bk-long"> ${esc(timeSaid(p))}</span></span> <span class="arrow" aria-hidden="true">→</span>`
    : `<span>Book the call</span> <span class="arrow" aria-hidden="true">→</span>`;
  // the button always books; what is still needed is said under it, and a press goes to the first of it
  const still = left.length ? `Still needed: ${listed(left.map(([, w]) => w))}.` : "";
  $("#bk-submit").innerHTML = book;
  $("#bk-sum-go").innerHTML = book;
  $("#bk-left").textContent = still;
  $("#bk-sum-left").textContent = still;
  // a step done shows a tick in place of its number
  $("#bk-time-h").closest(".bk-card").classList.toggle("is-done", Boolean(p));
  $("#bk-file-h").closest(".bk-card").classList.toggle("is-done", Boolean(kept));
  $("#bk-you-h").closest(".bk-card").classList.toggle("is-done", !left.some(([k]) => k !== "time" && k !== "file"));
  const to = form.elements.namedItem("email");
  const mail = String(to.value).trim() && to.checkValidity() ? String(to.value).trim() : "";
  $("#bk-sum-email").textContent = mail || "Not given yet";
  $("#bk-sum-email").classList.toggle("is-set", Boolean(mail));
  for (const b of [$("#bk-submit"), $("#bk-sum-go")]) b.classList.toggle("is-wait", left.length > 0);
  $("#bk-acc-note").hidden = !counted || form.elements.namedItem("accounts").value !== String(counted);
  $("#bk-sum-time").textContent = p ? `${timeSaid(p)}${OWN ? ` (${p.when} Central)` : " Central"}` : "Not picked yet";
  $("#bk-sum-time").classList.toggle("is-set", Boolean(p));
  $("#bk-sum").classList.toggle("has-time", Boolean(p));
  const link = `${location.origin}/book${picked ? `?at=${encodeURIComponent(picked)}` : ""}`;
  $("#bk-away").href = `mailto:?subject=${encodeURIComponent("Book my Hubricon call")}&body=${encodeURIComponent(`Twenty minutes with Hagen at Hubricon, on my own numbers. Open this on the computer with the invoice export:\n\n${link}`)}`;
}

function draw() {
  const ds = days();
  if (!ds.some((d) => d.key === day)) day = ds[0]?.key ?? null;
  $("#bk-days").classList.toggle("is-chosen", chose);
  $("#bk-days").innerHTML = `<legend class="sr-only">Day</legend>` + (ds.length
    ? ds.map((d) => { const [w, n, m] = d.date.split(" ");
      return `<label class="bk-day"><input type="radio" name="day" value="${esc(d.key)}"${d.key === day ? " checked" : ""}>`
        + `<span class="bk-day-w">${esc(w)}</span><span class="bk-day-n">${esc(n)}</span><span class="bk-day-m">${esc(m)}</span></label>`; }).join("")
    : `<p class="bk-note">No open times this week. New ones open each morning.</p>`);
  const slots = times.filter((t) => t.dayKey === day);
  $("#bk-slots").innerHTML = `<legend class="sr-only">Time</legend>` + slots.map((t) => `<label class="bk-slot"><input type="radio" name="at" value="${esc(t.at)}"${t.at === picked ? " checked" : ""}>`
    + `<span>${esc(OWN ? clock(t.at, ZONE) : t.when)}</span>${OWN ? `<small>${esc(t.when)} Central</small>` : ""}</label>`).join("");
  const p = pickedTime(), d = ds.find((x) => x.key === day);
  $("#bk-slot-note").textContent = gone && !p ? "The time in your link was taken. Pick another." : p ? `${p.date}, ${p.when} to ${clock(Date.parse(p.at) + 20 * 60e3, CENTRAL)} Central.` : d ? `Pick a time on ${d.date}.` : "";
  state();
}

$("#bk-days").addEventListener("change", (e) => { if (e.target.name === "day") { day = e.target.value; chose = true; draw(); } });
$("#bk-slots").addEventListener("change", (e) => { if (e.target.name === "at") { picked = e.target.value; chose = true; gone = false; $("#bk-said").textContent = ""; draw(); } });
form.addEventListener("input", state);

// what the file showed, in the same place and the same shape as the example it replaces: the total, then the
// biggest three, each with its range and its reason; how each range was set is one fold below
function found(r) {
  const top = r.finds.slice(0, 3).map((f) => `<li class="bk-find"><span class="bk-find-k">${esc(kindSaid(f.kind))}</span>`
    + `<b class="bk-find-who">${esc(f.who)}</b><span class="bk-find-usd"><span class="money">${usd100(f.worth.low)} to ${usd100(f.worth.high)}</span> <span class="bk-yr">a year</span></span>`
    + `<span class="bk-find-why">${esc(f.detail)}</span></li>`).join("");
  const how = r.finds.slice(0, 3).map((f) => `<li><b>${esc(f.who)}:</b> ${esc(f.assumption)}.</li>`).join("");
  const more = r.finds.length - 3;
  return `<div class="bk-found-head"><span class="bk-k">What Hubris found in your file</span>`
    + `<p class="bk-found-total"><span class="money">${usd(r.total.low)} to ${usd(r.total.high)}</span> <span class="bk-found-yr">a year</span></p>`
    + `<p class="bk-found-what">What your accounts could bring back each year, in sales and cash. An estimate from this file's lines${r.asOf ? `, up to ${esc(said(r.asOf))}` : ""}. The biggest three:</p></div>`
    + `<ol class="bk-finds">${top}</ol>`
    + `<p class="bk-found-next">${more > 0 ? `Hagen walks you through these and the other ${more === 1 ? "one" : more} on the call.` : "Hagen walks you through each one on the call."}</p>`
    + `<details class="bk-more bk-how-set"><summary>How each range was set</summary><ul class="bk-more-body">${how}</ul></details>`;
}

async function read(file) {
  const state_ = $("#bk-file-state");
  $("#bk-drop").classList.add("loaded");
  $("#bk-choose").textContent = "Replace file";
  $("#bk-file-label").textContent = file.name;
  fileName = file.name;
  state_.textContent = "Reading…";
  const text = await file.text();
  const got = importInvoices(text);
  const box = $("#bk-found");
  if (got.ask) {
    // a file it cannot read is answered beside the box, and whatever was read before stays
    $("#bk-ask").hidden = false; $("#bk-ask").textContent = got.ask; state_.textContent = "Not read yet. See below.";
    $("#bk-drop").classList.remove("loaded"); $("#bk-choose").textContent = "Choose file";
    if (!kept) $("#bk-sum-file").textContent = "Not read yet";
    state(); return;
  }
  $("#bk-ask").hidden = true;
  const r = firstRun(got.rows, { file: file.name });
  run = r;
  $("#bk-grid").classList.add("has-file");
  kept = keptOf(r);
  lines = got.rows.length;
  state_.textContent = `Read: ${lines.toLocaleString("en-US")} lines. Drop another file to replace it.`;
  $("#bk-needs").hidden = true;
  $("#bk-sum-file").textContent = `${file.name}, ${lines.toLocaleString("en-US")} lines read`;
  $("#bk-sum-file").classList.add("is-set");
  // the accounts question, answered from the file until they change it
  const acc = form.elements.namedItem("accounts");
  if ((!acc.value || acc.value === String(counted)) && r.accounts > 0) {
    acc.value = String(r.accounts);
    counted = r.accounts;
    $("#bk-acc-note").hidden = false;
    $("#bk-acc-note").textContent = `Hubris counted ${r.accounts.toLocaleString("en-US")} in your file. Change it if some no longer buy.`;
  }
  box.hidden = false;
  if (!clears(kept)) {
    // under the bar: the honest note, and no booking
    box.innerHTML = `<p class="bk-honest">${esc(HONEST_NOTE)}</p>`;
    $("#bk-rest").hidden = true;
    $("#bk-sum").hidden = true;
    return;
  }
  $("#bk-rest").hidden = false;
  $("#bk-sum").hidden = false;
  box.innerHTML = found(r);
  state();
}
$("#bk-file").addEventListener("change", (e) => { const f = e.target.files?.[0]; if (f) read(f); });
for (const ev of ["dragover", "dragenter"]) $("#bk-drop").addEventListener(ev, (e) => { e.preventDefault(); $("#bk-drop").classList.add("over"); });
for (const ev of ["dragleave", "drop"]) $("#bk-drop").addEventListener(ev, () => $("#bk-drop").classList.remove("over"));
$("#bk-drop").addEventListener("drop", (e) => { e.preventDefault(); const f = e.dataTransfer?.files?.[0]; if (f) read(f); });

// a press while something is missing goes to the first thing missing and says what it is
const GO = { time: "#bk-days", file: "#bk-drop" };
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const said_ = $("#bk-said");
  const left = missing();
  if (left.length) {
    const [key, words] = left[0];
    said_.textContent = key === "time" ? "Pick a time first." : key === "file" ? "Drop your invoice export first, so Hagen has your numbers before the call." : `Add ${words} to book.`;
    const el = GO[key] ? $(GO[key]) : form.elements.namedItem(key);
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    if (!GO[key]) el.focus({ preventScroll: true });
    return;
  }
  const d = new FormData(form);
  const body = { at: picked, figures: kept, accounts: Number(d.get("accounts")), tools: d.get("tools"), first: d.get("first"), business: d.get("business"),
    city: d.get("city"), email: d.get("email"), phone: d.get("phone"), okToText: d.get("okToText") === "on", website: d.get("website"), tz: ZONE };
  const p = pickedTime();
  for (const b of [$("#bk-submit"), $("#bk-sum-go")]) b.disabled = true;
  said_.textContent = "Booking…";
  let res, data = {};
  try { res = await fetch("/api/book", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); data = await res.json(); }
  catch { res = { status: 0 }; }
  for (const b of [$("#bk-submit"), $("#bk-sum-go")]) b.disabled = false;
  if (res.status !== 200) {
    said_.textContent = data.say ?? "That didn't go through. Try again in a minute.";
    if (data.times) { times = data.times; picked = null; draw(); }
    return;
  }
  const b = data.booked;
  $("#bk-grid").hidden = true;
  $("#bk-done").hidden = false;
  // the day, then the time on one line: "Thu 10 Dec," / "10:00 AM Central."
  $("#bk-done-h").innerHTML = p ? `${esc(p.date)},<br><span class="bk-nowrap">${esc(OWN ? clock(p.at, ZONE) : p.when)}${OWN ? ` (${esc(p.when)} Central)` : " Central"}.</span>`
    : esc(`Booked: ${b.label ?? new Date(b.at).toLocaleString()}.`);
  $("#bk-done-to").textContent = body.email;
  if (p) $("#bk-done-when").textContent = `${timeSaid(p)}${OWN ? ` (${p.when} Central)` : " Central"}.`;
  $("#bk-ics").href = URL.createObjectURL(new Blob([b.ics], { type: "text/calendar" }));
  // the same event for Google's and Outlook's own add-an-event pages: the title, the time and one line, nothing else
  const start = new Date(b.at), end = new Date(start.getTime() + 20 * 60e3);
  $("#bk-done-long").textContent = `20 minutes, until ${clock(end, OWN ? ZONE : CENTRAL)}. Nothing is charged for it.`;
  const title = `Hubricon: ${body.business || "your numbers"} with Hagen`, about = "Twenty minutes on your own numbers. The Google Meet link is in Hagen's invite.";
  const gcal = (x) => x.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  $("#bk-cal-google").href = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${gcal(start)}/${gcal(end)}&details=${encodeURIComponent(about)}`;
  $("#bk-cal-outlook").href = `https://outlook.live.com/calendar/0/deeplink/compose?path=%2Fcalendar%2Faction%2Fcompose&rru=addevent&subject=${encodeURIComponent(title)}&startdt=${encodeURIComponent(start.toISOString())}&enddt=${encodeURIComponent(end.toISOString())}&body=${encodeURIComponent(about)}`;
  // what Hagen will have open: the business, the file and the estimate, as the page showed them
  const row = (k, v) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`;
  $("#bk-recap").innerHTML = row("Business", esc(body.business))
    + row("Hubris found", `<span class="bk-recap-total"><span class="money bk-nowrap">${usd(kept.low)} to ${usd(kept.high)}</span> <span class="bk-found-yr">a year</span></span><span>An estimate from your file</span>`)
    + row("The biggest three", run.finds.slice(0, 3).map((f) => `<span class="bk-recap-find"><b>${esc(f.who)}</b><span class="bk-recap-kind"><span>${esc(kindSaid(f.kind))}</span><span class="bk-nowrap"><span class="money">${usd100(f.worth.low)} to ${usd100(f.worth.high)}</span> a year</span></span></span>`).join(""));
  $("#bk-recap-kept").textContent = `Your file, ${fileName}, stayed in this browser. Hagen has the figures above, never its lines.`;
  scrollTo({ top: 0 });
});

// on a phone the summary rides at the foot of the screen once a time is picked, out of the way while the times
// are on screen and once the form's own button shows
if ("IntersectionObserver" in window) {
  new IntersectionObserver(([en]) => $("#bk-sum").classList.toggle("is-near", en.isIntersecting)).observe($("#bk-submit"));
  new IntersectionObserver(([en]) => $("#bk-sum").classList.toggle("is-picking", en.isIntersecting)).observe($("#bk-slots"));
}

draw();
