// /money: who owes him and which regulars stopped coming, read in his own browser from his invoices
// file (or names typed in), each with a text already written (lib/money.js). Nothing is sent anywhere:
// this script makes no request but the made-up example file, and keeps only his own name, business and
// pay link in this browser, for signing his texts.
import { mailLink, moneyOnTable, readCustomers, readTyped, smsLink, textFor } from "/lib/money.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const usd = (c) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso) => `${MON[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
const EXAMPLE_DAY = new Date("2026-12-01T12:00:00Z");
const KEY = "hubricon_money_me";

const me = () => ({ name: $("me-name").value.trim(), business: $("me-business").value.trim(), payLink: /^https?:\/\//.test($("me-pay").value.trim()) ? $("me-pay").value.trim() : "" });
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
  $("me-name").value = saved.name ?? ""; $("me-business").value = saved.business ?? ""; $("me-pay").value = saved.payLink ?? "";
} catch (e) {}
for (const id of ["me-name", "me-business", "me-pay"]) $(id).addEventListener("change", () => { try { localStorage.setItem(KEY, JSON.stringify(me())); } catch (e) {} });

function fail(message) { const e = $("err"); e.textContent = message; e.hidden = false; }

function months(days) {
  const m = Math.round(days / 30.4);
  return m <= 1 ? "every month or so" : `about every ${m} months`;
}

function show(read, { example = false, today = new Date() } = {}) {
  $("err").hidden = true;
  const m = moneyOnTable(read, { today });
  const sign = me();
  const row = (who, amount, why, text) => `<div class="row"><div class="r1"><span>${esc(who)}</span><span class="amt">${esc(amount)}</span></div>
    <div class="why">${esc(why)}</div>
    <a class="send" href="${esc(smsLink(text))}">Text ${esc(/^made-up/i.test(who) ? who : who.split(" ")[0])}</a>
    <a class="mail" href="${esc(mailLink(text))}">or email it</a></div>`;

  $("owed-block").hidden = !m.owed.length;
  $("owed-head").textContent = `${m.owed.length} ${m.owed.length === 1 ? "person owes" : "people owe"} you`;
  $("owed-total").textContent = usd(m.owedCents);
  $("owed-list").innerHTML = m.owed.map((o) => row(o.customer, usd(o.cents),
    read.columns.customer === "typed" ? "As you typed it." : `${o.invoices.length === 1 ? "Billed" : `${o.invoices.length} invoices, the first billed`} ${day(o.oldest)}: ${o.days} days ago.`,
    textFor("owed", o, sign))).join("");

  $("quiet-block").hidden = !m.quiet.length;
  $("quiet-head").textContent = `${m.quiet.length} ${m.quiet.length === 1 ? "regular hasn't" : "regulars haven't"} been back`;
  $("quiet-total").textContent = `${usd(m.quietCents)} a year`;
  $("quiet-sub").textContent = "At each one's usual pace. One text each brings them back on the schedule.";
  $("quiet-list").innerHTML = m.quiet.map((q) => row(q.customer, `${usd(q.yearCents)} a year`,
    `Came ${months(q.every)}, ${q.visits} times. Last: ${day(q.last)}, ${q.since} days ago.`, textFor("quiet", q, sign))).join("");

  if (!m.owed.length && !m.quiet.length) {
    $("owed-block").hidden = false;
    $("owed-head").textContent = "Nobody owes you on this file";
    $("owed-total").textContent = "$0";
    $("owed-list").innerHTML = "";
  }
  $("rule-owed").textContent = m.rules.owed;
  $("rule-quiet").textContent = m.rules.quiet;
  $("read-note").textContent = read.columns.customer === "typed" ? "Read from what you typed."
    : `Read from ${read.rows.length} invoices, ${day(read.first)} to ${day(read.last)}: names from "${read.columns.customer}", amounts owed from "${read.columns.owed ?? read.columns.status}". ${read.notes.join(" ")}`;
  $("label").hidden = !example;
  $("in").hidden = true;
  $("out").hidden = false;
  window.scrollTo(0, 0);
  for (const a of document.querySelectorAll(".send")) a.addEventListener("click", () => { a.classList.add("sent"); a.textContent = "Opened in Messages"; });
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
$("again").addEventListener("click", () => { $("out").hidden = true; $("in").hidden = false; $("file").value = ""; });
