// /money: who owes him and which regulars stopped coming, read in his own browser from his invoices
// file (or names typed in), each with a text already written (lib/money.js). Nothing is sent anywhere:
// this script makes no request but the made-up example file, and keeps only his own name, business and
// pay link in this browser, for signing his texts.
import { mailLink, moneyOnTable, readCustomers, readShare, readTyped, shareHash, shareText, smsLink, textFor } from "/lib/money.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const usd = (c) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso) => `${MON[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const EXAMPLE_DAY = new Date("2026-12-01T12:00:00Z");
const KEY = "hubricon_money_me";

const me = () => ({ name: $("me-name").value.trim(), business: $("me-business").value.trim(), payLink: /^https?:\/\//.test($("me-pay").value.trim()) ? $("me-pay").value.trim() : "" });
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
  $("me-name").value = saved.name ?? ""; $("me-business").value = saved.business ?? ""; $("me-pay").value = saved.payLink ?? "";
} catch (e) {}
for (const id of ["me-name", "me-business", "me-pay"]) $(id).addEventListener("change", () => { try { localStorage.setItem(KEY, JSON.stringify(me())); } catch (e) {} });

function fail(message) { const e = $("err"); e.textContent = message; e.hidden = false; }

/** His rhythm in words: "every week", "every 3 weeks", "about every 3 months". */
function rhythm(days) {
  if (days < 45) { const w = Math.max(1, Math.round(days / 7)); return w === 1 ? "every week" : `every ${w} weeks`; }
  const m = Math.round(days / 30.4);
  return m <= 1 ? "about every month" : `about every ${m} months`;
}

function show(read, { example = false, shared = false, today = new Date() } = {}) {
  $("err").hidden = true;
  $("shared").hidden = !shared;
  const m = moneyOnTable(read, { today });
  const sign = me();
  const typed = read.columns.customer === "typed";
  const short = (who) => (/^made-up/i.test(who) ? who : who.split(/[\s,]+/)[0]);
  const row = (who, amount, why, text, phone) => `<div class="row"><div class="r1"><span>${esc(who)}</span><span class="amt">${esc(amount)}</span></div>
    <div class="why">${esc(why)}</div>
    ${text ? `<a class="send" href="${esc(smsLink(text, phone))}">Text ${esc(short(who))}</a>
    <a class="mail" href="${esc(mailLink(text))}">or email it</a>` : ""}</div>`;

  // what is owed, only when the file can say so
  $("owed-block").hidden = !read.owedKnown;
  $("billed-only").hidden = read.owedKnown;
  if (read.owedKnown) {
    $("owed-head").textContent = m.owed.length ? `${m.owed.length} ${m.owed.length === 1 ? "person owes" : "people owe"} you, past due` : "Nobody is past due on this file";
    $("owed-total").textContent = usd(m.owedCents);
    $("owed-tap").hidden = !m.owed.length;
    $("owed-list").innerHTML = m.owed.map((o) => row(o.customer, usd(o.cents),
      typed ? (shared ? "As typed on your call." : "As you typed it.") : `${o.invoices.length === 1 ? "Due" : `${o.invoices.length} invoices, the first due`} ${day(o.due)}: ${o.days} days ago.`,
      textFor("owed", o, sign), o.phone)).join("");
    $("notdue-block").hidden = !m.notDue.length;
    $("notdue-head").textContent = `Billed, not due yet: ${usd(m.notDueCents)} from ${m.notDue.length} ${m.notDue.length === 1 ? "customer" : "customers"}`;
    $("notdue-list").innerHTML = m.notDue.map((o) => row(o.customer, usd(o.cents), `Due ${day(o.due)}.`, null)).join("");
  }

  $("quiet-block").hidden = !m.quiet.length;
  $("quiet-head").textContent = `${m.quiet.length} ${m.quiet.length === 1 ? "regular hasn't" : "regulars haven't"} been back`;
  $("quiet-total").textContent = `${usd(m.quietCents)} a year`;
  $("quiet-sub").textContent = `At each one's usual pace, never more than each was billed the year before. Counted to the end of your file, ${day(m.fileEnd)}.`
    + `${m.underAYear ? " Your file covers under a year, so a customer who only comes in season can show here." : ""}`
    + " Check each name before you send: one customer under two spellings shows twice.";
  $("quiet-list").innerHTML = m.quiet.map((q) => row(q.customer, `${usd(q.yearCents)} a year`,
    `Came ${rhythm(q.every)}, ${q.visits} visits. Last: ${day(q.last)}, ${q.since} days before your file ends.`, textFor("quiet", q, sign), q.phone)).join("");

  $("unread").hidden = !read.unread?.length;
  $("unread").textContent = read.unread?.length ? `Not read, so not on the list: ${read.unread.map((l) => `"${l}"`).join(", ")}. Write each as a name, then the amount.` : "";
  $("rule-owed").textContent = m.rules.owed;
  $("rule-quiet").textContent = m.rules.quiet;
  $("read-note").textContent = typed ? (shared ? "Read from the list typed on your call and sent to you in the link." : "Read from what you typed.")
    : `Read from ${read.rows.length} lines, ${day(read.first)} to ${day(read.last)}: names from "${read.columns.customer}"${read.columns.owed ? `, what is owed from "${read.columns.owed}"` : read.columns.status ? `, what is owed from "${read.columns.status}"` : ""}${read.columns.due ? `, due dates from "${read.columns.due}"` : ""}. ${read.notes.join(" ")}`;
  $("label").hidden = !example;
  $("in").hidden = true;
  $("out").hidden = false;
  window.scrollTo(0, 0);
  for (const a of document.querySelectorAll(".send")) a.addEventListener("click", () => { a.classList.add("sent"); a.textContent = "Tapped"; });
}

$("file").addEventListener("change", async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  if (/\.(xlsx?|pdf)$/i.test(f.name)) return fail("Choose the CSV version of the file. Most apps call it Export, then CSV.");
  try { show(readCustomers(await f.text())); } catch (err) { fail(err.message); }
});
$("show").addEventListener("click", () => { try { show(readTyped($("typed").value)); } catch (err) { fail(err.message); } });
$("example").addEventListener("click", async () => {
  try { show(readCustomers(await (await fetch("/assets/examples/MADE-UP-shop-invoices.csv")).text()), { example: true, today: EXAMPLE_DAY }); }
  catch (err) { fail("The example didn't load. Try again."); }
});
$("again").addEventListener("click", () => { $("out").hidden = true; $("in").hidden = false; $("file").value = ""; history.replaceState(null, "", location.pathname); });

// the list typed on a call, sent on to the owner's phone: it rides after "#", which no server sees.
// Only the list travels: never the sender's own name, business or pay link.
function shareUrl() {
  const typed = $("typed").value.trim();
  if (!typed) { fail('Type who owes them first, one a line: "Johnson 450".'); return null; }
  try { readTyped(typed); return `${location.origin}${location.pathname}${shareHash({ typed })}`; } catch (err) { fail(err.message); return null; }
}
$("share-send").addEventListener("click", () => {
  const url = shareUrl();
  if (!url) return;
  $("share-url").value = url;
  $("share-copy-row").hidden = false;
  location.href = smsLink(shareText(url), $("share-to").value);
});
$("share-copy").addEventListener("click", async () => {
  const url = $("share-url").value || shareUrl();
  if (!url) return;
  $("share-url").value = url;
  $("share-copy-row").hidden = false;
  try { await navigator.clipboard.writeText(shareText(url)); $("share-copy").textContent = "Copied: paste it into a text"; }
  catch (e) { $("share-url").select(); $("share-copy").textContent = "Select the link above and copy it"; }
});

// opened from such a link: the list is on screen at once, marked as typed on his call. His own
// signature fields stay his: nothing from the link is filled into them or saved.
const shared = readShare(location.hash);
if (shared?.broken) fail("This link arrived cut short. Reply to the text and ask for it again.");
else if (shared) {
  $("typed").value = shared.typed;
  try { show(readTyped(shared.typed), { shared: true }); } catch (err) { fail(err.message); }
}
