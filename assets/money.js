// /money: the quotes he gave that didn't close, who owes him and which regulars stopped coming, read in
// his own browser from his invoices and quotes files (or names typed in), each with a text already
// written (lib/money.js). Nothing is sent anywhere: this script makes no request but the made-up example
// files, and keeps only his own name, business and pay link in this browser, for signing his texts.
import { cleanFrom, mailLink, mergeReads, moneyOnTable, QUOTE_RULE, QUOTE_WORD, readCustomers, readShare, readTyped, shareHash, shareText, smsLink, textFor } from "/lib/money.js";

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

function show(read, { example = false, shared = false, today = new Date(), files = null } = {}) {
  $("err").hidden = true;
  $("shared").hidden = !shared;
  const m = moneyOnTable(read, { today });
  const sign = me();
  const typed = read.columns.customer === "typed";
  // one file read as invoices: he can say it was his quotes, and it is read again as quotes
  lastFiles = files;
  const asInvoices = (files ?? []).map((f, i) => ({ ...f, i })).filter((f) => !f.quotes);
  $("as-quotes").hidden = !asInvoices.length;
  $("as-quotes").innerHTML = asInvoices.map((f) => `<button class="go ghost" type="button" data-i="${f.i}">${esc(f.name)} is my quotes: read it as quotes</button>`).join("");
  const short = (who) => (/^made-up/i.test(who) ? who : who.split(/[\s,]+/)[0]);
  const row = (who, amount, why, text, phone) => `<div class="row"><div class="r1"><span>${esc(who)}</span><span class="amt">${esc(amount)}</span></div>
    <div class="why">${esc(why)}</div>
    ${text ? `<a class="send" href="${esc(smsLink(text, phone))}">Text ${esc(short(who))}</a>
    <a class="mail" href="${esc(mailLink(text))}">or email it</a>` : ""}</div>`;

  // the quotes he gave that never closed: first, since one closed is worth more than most balances owed
  $("quotes-block").hidden = !m.quotes.length;
  $("quotes-head").textContent = `${m.quotes.length} ${m.quotes.length === 1 ? "quote" : "quotes"} still open`;
  $("quotes-total").textContent = `${usd(m.quotesCents)} quoted`;
  $("quotes-sub").textContent = "Tap Text: a short check-in in your words, with the price left to the quote they have. Check each one before you send: a job won some other way can show here.";
  const range = (q) => (q.options > 1 && q.top !== q.cents ? `${usd(q.cents)} to ${usd(q.top)}` : usd(q.top));
  $("quotes-list").innerHTML = m.quotes.map((q) => row(q.customer, range(q),
    [q.typed ? (shared ? "As typed for you." : "As you typed it.") : `Quoted ${day(q.date)}: ${q.days} days ago.`,
      q.options > 1 ? `${q.options} options.` : "", q.job && !q.typed ? q.job : ""].filter(Boolean).join(" "),
    textFor("quote", q, sign), q.phone)).join("");

  // what is owed, only when the file can say so; a file of quotes alone is read for its quotes only
  const invoices = read.rows.length > 0;
  $("owed-block").hidden = !invoices || !read.owedKnown;
  $("billed-only").hidden = !invoices || read.owedKnown;
  if (read.owedKnown) {
    $("owed-head").textContent = m.owed.length ? `${m.owed.length} ${m.owed.length === 1 ? "person owes" : "people owe"} you, past due` : "Nobody is past due on this file";
    $("owed-total").textContent = usd(m.owedCents);
    $("owed-tap").hidden = !m.owed.length;
    $("owed-list").innerHTML = m.owed.map((o) => row(o.customer, usd(o.cents),
      typed ? (shared ? "As typed for you." : "As you typed it.") : `${o.invoices.length === 1 ? "Due" : `${o.invoices.length} invoices, the first due`} ${day(o.due)}: ${o.days} days ago.`,
      textFor("owed", o, sign), o.phone)).join("");
    $("notdue-block").hidden = !m.notDue.length;
    $("notdue-head").textContent = `Billed, not due yet: ${usd(m.notDueCents)} from ${m.notDue.length} ${m.notDue.length === 1 ? "customer" : "customers"}`;
    $("notdue-list").innerHTML = m.notDue.map((o) => row(o.customer, usd(o.cents), `Due ${day(o.due)}.`, null)).join("");
  }

  $("quiet-block").hidden = !invoices || !m.quiet.length;
  $("quiet-head").textContent = `${m.quiet.length} ${m.quiet.length === 1 ? "regular hasn't" : "regulars haven't"} been back`;
  $("quiet-total").textContent = `${usd(m.quietCents)} a year`;
  $("quiet-sub").textContent = `At each one's usual pace, never more than each was billed the year before. Counted to the end of your file, ${day(m.fileEnd)}.`
    + `${m.underAYear ? " Your file covers under a year, so a customer who only comes in season can show here." : ""}`
    + " Check each name before you send: one customer under two spellings shows twice.";
  $("quiet-list").innerHTML = m.quiet.map((q) => row(q.customer, `${usd(q.yearCents)} a year`,
    `Came ${rhythm(q.every)}, ${q.visits} visits. Last: ${day(q.last)}, ${q.since} days before your file ends.`, textFor("quiet", q, sign), q.phone)).join("");

  $("unread").hidden = !read.unread?.length;
  $("unread").textContent = read.unread?.length ? `Not read, so not on the list: ${read.unread.map((l) => `"${l}"`).join(", ")}. Write each as a name, then the amount.` : "";
  const off = [m.quotesLeft.closed ? `${m.quotesLeft.closed} billed after the quote` : "", m.quotesLeft.old ? `${m.quotesLeft.old} over a year old` : ""].filter(Boolean);
  $("rule-quotes").textContent = `${QUOTE_RULE}${off.length ? ` Left off here: ${off.join(", ")}.` : ""}`;
  $("rule-owed").textContent = m.rules.owed;
  $("rule-quiet").textContent = m.rules.quiet;
  const nq = read.quotes?.length ?? 0;
  const what = [invoices ? `${read.rows.length} invoice lines` : "", nq ? `${nq} open ${nq === 1 ? "quote" : "quotes"} before the checks below` : ""].filter(Boolean).join(" and ");
  $("read-note").textContent = typed ? (shared ? "Read from the list typed for you and sent to you in the link." : "Read from what you typed.")
    : `Read from ${what}, ${day(read.first)} to ${day(read.last)}: names from "${read.columns.customer}"${invoices && read.columns.owed ? `, what is owed from "${read.columns.owed}"` : invoices && read.columns.status ? `, what is owed from "${read.columns.status}"` : ""}${invoices && read.columns.due ? `, due dates from "${read.columns.due}"` : ""}. ${read.notes.join(" ")}`;
  $("label").hidden = !example;
  $("in").hidden = true;
  $("out").hidden = false;
  window.scrollTo(0, 0);
  for (const a of document.querySelectorAll(".send")) a.addEventListener("click", () => { a.classList.add("sent"); a.textContent = "Tapped"; });
}

// his invoices file, his quotes file, or both chosen at once: each is sorted by its own headers
let lastFiles = null;
// files: [{ name, text, quotes }], quotes true when he said that file is his quotes
const readFiles = (files) => {
  const reads = files.map((f) => readCustomers(f.text, { asQuotes: f.quotes, needInvoices: false }));
  reads.forEach((r, i) => { if (r.quotesOnly) files[i].quotes = true; });
  return mergeReads(reads);
};
$("file").addEventListener("change", async (e) => {
  const chosen = [...(e.target.files ?? [])];
  if (!chosen.length) return;
  if (chosen.some((f) => /\.(xlsx?|pdf)$/i.test(f.name))) return fail("Choose the CSV version of the file. Most apps call it Export, then CSV.");
  try { const files = await Promise.all(chosen.map(async (f) => ({ name: f.name, text: await f.text(), quotes: false }))); show(readFiles(files), { files }); } catch (err) { fail(err.message); }
});
$("as-quotes").addEventListener("click", (e) => {
  const i = e.target.closest("button")?.dataset.i;
  if (i == null || !lastFiles) return;
  lastFiles[+i].quotes = true;
  try { show(readFiles(lastFiles), { files: lastFiles }); } catch (err) { fail(err.message); }
});
// the two boxes, as one list: each line from the quotes box carries the word "quote", so it stays a
// quote wherever it lands, in a link or split across two texts
function typedList() {
  const quotes = $("typed-quotes").value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => (QUOTE_WORD.test(l) ? l : `${l} quote`));
  return [$("typed").value.trim(), ...quotes].filter(Boolean).join("\n");
}
$("show").addEventListener("click", () => { try { show(readTyped(typedList(), new Date(), { needOwed: false })); } catch (err) { fail(err.message); } });
$("example").addEventListener("click", async () => {
  try {
    const texts = await Promise.all([fetch("/assets/examples/MADE-UP-shop-invoices.csv"), fetch("/assets/examples/MADE-UP-shop-quotes.csv")].map(async (r) => (await r).text()));
    show(readFiles(texts.map((text, i) => ({ name: ["invoices", "quotes"][i], text, quotes: false }))), { example: true, today: EXAMPLE_DAY });
  } catch (err) { fail("The example didn't load. Try again."); }
});
$("again").addEventListener("click", () => { $("out").hidden = true; $("in").hidden = false; $("file").value = ""; history.replaceState(null, "", location.pathname); });

// the list typed by the caller, sent on to the owner's phone: it rides after "#", which no server sees.
// Only the list and the sender's own typed name travel: never his business or pay link.
// the box is the caller's tool: it shows only on /money#call, never to an owner who opens the page
const FROM_KEY = "hubricon_money_from";
if (location.hash === "#call") {
  $("share").hidden = false;
  try { $("share-from").value = localStorage.getItem(FROM_KEY) ?? ""; } catch (e) {}
}
const from = () => cleanFrom($("share-from").value);
function shareUrl() {
  if (!from()) { fail("Type your name first, so they know who sent it."); return null; }
  try { localStorage.setItem(FROM_KEY, from()); } catch (e) {}
  const typed = typedList();
  if (!typed) { fail('Type who owes them, or the quotes they gave, first, one a line: "Johnson 450".'); return null; }
  try { readTyped(typed, new Date(), { needOwed: false }); return `${location.origin}${location.pathname}${shareHash({ typed, from: from() })}`; } catch (err) { fail(err.message); return null; }
}
const holds = () => { const ls = typedList().split("\n").filter(Boolean); return { quotes: ls.some((l) => QUOTE_WORD.test(l)), owed: ls.some((l) => !QUOTE_WORD.test(l)) }; };
$("share-send").addEventListener("click", () => {
  const url = shareUrl();
  if (!url) return;
  $("share-url").value = url;
  $("share-copy-row").hidden = false;
  location.href = smsLink(shareText(url, from(), holds()), $("share-to").value);
});
$("share-copy").addEventListener("click", async () => {
  const url = shareUrl();
  if (!url) return;
  $("share-url").value = url;
  $("share-copy-row").hidden = false;
  try { await navigator.clipboard.writeText(shareText(url, from(), holds())); $("share-copy").textContent = "Copied: paste it into a text"; }
  catch (e) { $("share-url").select(); $("share-copy").textContent = "Select the link above and copy it"; }
});

// opened from such a link: the list is on screen at once, marked as typed on his call. His own
// signature fields stay his: nothing from the link is filled into them or saved.
const shared = readShare(location.hash);
if (shared?.broken) fail("This link arrived cut short. Reply to the text and ask for it again.");
else if (shared) {
  const lines = shared.typed.split(/\r?\n/);
  $("typed").value = lines.filter((l) => !QUOTE_WORD.test(l)).join("\n");
  $("typed-quotes").value = lines.filter((l) => QUOTE_WORD.test(l)).join("\n");
  $("shared-by").textContent = shared.from ? `The text that sent you here is signed ${shared.from}.` : "A list typed for you.";
  try { show(readTyped(shared.typed, new Date(), { needOwed: false }), { shared: true }); } catch (err) { fail(err.message); }
}
