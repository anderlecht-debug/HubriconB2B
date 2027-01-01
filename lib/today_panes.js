/**
 * The one row of Today that is open (docs/build/HANDS.md): a picture from their own files, the work already done, then the
 * choice; where it comes from is last. A press is kept by lib/today_press.js.
 *
 *   pane(row, st, { today, stale, owner, wrote })   the right part. A gap of the owner's is its facts, then one filled button, Build it, and
 *                       what can be done by hand closed under it (st.hand: the ones opened). wrote: { id, name, on }, what their LLM wrote for it. row: lib/today_screen.js rowsOf; st: what this person has moved or typed and not
 *                       kept: { notes: { [id]: text }, prices: { [id]: { [item]: price } }, typed: { [id]: { [item]: text } }, off: { [id]: [invoice] }, anyway: { [id]: true } }
 *                       stale: { day, days } where the files are older than this business ever leaves them (lib/day_said.js): said before
 *                       a note is offered, since what it says may have been put right since
 *   priceIn(row, st, p) what stands in one price box: { price } or { say, far, price } (lib/price_box.js)
 *   startOf(item)       the price a new one starts from: what keeps the margin they had, never under what they charge
 *   priceNow(item, x)   the picture and the sentence under a price, drawn again while it is moved
 *   mailOf(to, note)    { href, whole }: their own email program with the note in it. A note too long for a link goes in as
 *                       its subject alone (whole: false), and the screen copies the words
 *
 * The words say what a button really does: nothing here is sent by us. Loaded by the browser. Pure.
 */
import { ANSWERS, NAMED, unpaidNote } from "./gap_answers.js";
import { aiText } from "./ai_words.js";
import { notesHtml } from "./line_names.js";
import { dayShort } from "./day_said.js";
import { readPrice } from "./price_box.js";
import { cellSaid, workForm } from "./build_stage.js";
import { buildHref } from "./built_table.js";
import { kindTile, listTile, tile } from "./icons.js";
import { buildButton, pieceAt } from "./built_page.js";
import { panel, thingHead } from "./three_part.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const usd = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
const cents = (n) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** The price of one, with the part of a cent where there is one: a sum done from it comes to our figure. */
const each = (n) => (Math.abs(n * 100 - Math.round(n * 100)) < 1e-6 ? cents(n) : `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`);
const num = (n) => Math.round(n * 100) / 100 === Math.round(n) ? Math.round(n).toLocaleString("en-US") : n.toLocaleString("en-US");
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pct = (n) => `${Math.max(0, Math.min(100, Math.round(n * 10) / 10))}%`;
const named = (x) => (x.href ? `<a class="ow-named" href="${esc(x.href)}">${esc(x.name ?? x.item)}</a>` : esc(x.name ?? x.item));

// ── pictures ──
/** Twelve months as columns. The months at the end with nothing in them are what it is about, so they are drawn. One the files stop inside says its last day, and an empty one of those is left blank. */
function months(list, dollars) {
  const most = Math.max(1, ...list.map((m) => m.n)), said = (n) => (dollars ? usd(n) : num(n)), none = list.findLastIndex((m) => m.n > 0), name = (m) => MONTH[+m.m.slice(5) - 1];
  return `<div class="td-ms" role="img" aria-label="${esc(list.map((m) => `${name(m)}${m.to ? ` 1 to ${m.to}` : ""} ${said(m.n)}`).join(", "))}">${list.map((m, i) => `<span class="td-m${m.to ? " is-part" : ""}"><span class="td-mw">${m.to && !m.n ? "" : i > none ? `<i class="is-none"></i>` : `<i style="height:${pct((m.n / most) * 100)}"></i>`}</span><b>${m.to && !m.n ? "" : esc(said(m.n))}</b><em>${name(m)}${m.to ? `<br>to ${m.to}` : ""}</em></span>`).join("")}</div>`;
}
/** Two amounts of days, or of money, one under the other. */
const bars = (list, warn = true) => { const most = Math.max(1, ...list.map((b) => b[2])); return `<div class="td-bars">${list.map(([name, said, n], i) => `<div><span>${esc(name)}</span><span class="td-bw"><i${i === list.length - 1 ? ` class="${warn ? "is-now" : "is-it"}"` : ""} style="width:${pct((n / most) * 100)}"></i></span><b>${esc(said)}</b></div>`).join("")}</div>`; };

// ── the note ──
const LONG = 1900;
export function mailOf(to, { subject, body }) {
  const e = (s) => encodeURIComponent(String(s).toWellFormed?.() ?? String(s)), at = to ? encodeURIComponent(to).replace(/%40/g, "@") : "", full = `mailto:${at}?subject=${e(subject)}&body=${e(String(body).replace(/\r?\n/g, "\r\n"))}`;
  return full.length <= LONG ? { href: full, whole: true } : { href: `mailto:${at}?subject=${e(subject)}`, whole: false };
}
/** No note is offered as ready on files older than this business ever leaves them, until they have said they want it anyway. */
const oldFiles = (row, st, o) => (o.stale && !st.anyway?.[row.id] ? panel("A note", `<p>Your files stop on ${dayShort(o.stale.day, o.today)}, ${num(o.stale.days)} days ago. ${row.pane === "unpaid" ? "They may have paid since" : row.pane === "not_arrived" ? "It may have come since" : row.pane === "billed_twice" ? "It may be put right already" : "They may have ordered since"}, so ${row.only ? "ask for newer files" : "send newer files"} before you write to them.</p><div class="td-do"><button type="button" class="ws-btn" data-td-anyway>Show me the note anyway</button></div>`) : null);
function notePanel(row, st, o) {
  const call = row.work.phone ? `<div class="td-do"><a class="ws-btn" href="tel:${esc(row.work.phone.replace(/[^\d+]/g, ""))}">Call ${esc(row.work.phone)}</a></div>` : "";
  if (!row.work.note) return call;
  const old = row.done ? null : oldFiles(row, st, o);
  if (old) return old;
  const w = row.work, body = st.notes[row.id] ?? (row.pane === "unpaid" ? unpaidNote(w, ticked(row, st)) : w.note.body), m = mailOf(w.to, { subject: w.note.subject, body });
  if (!body) return panel("A note, ready to send", `<p>Tick an invoice above to put it in the note.</p>`);
  // its buttons are in its head, so they are in sight wherever the words end
  return `<section class="tp-p"><div class="td-nh"><h3>A note, ready to send</h3><div class="td-do"><button type="button" class="ws-btn" data-td-copy>Copy it</button><a class="ws-btn ws-btn-1" data-td-mail href="${esc(m.href)}">Open in my email</a></div></div><div class="tp-b">`
    + `<textarea class="td-note" data-td-note rows="6" aria-label="The note">${esc(body)}</textarea>${call}<p class="td-q" role="status" aria-live="polite" data-td-note-said>${m.whole ? "" : "This note is too long to open in an email. Copy it, then paste it in."}</p></div></section>`;
}
/** What the owner presses last: it stands at the foot of the part, in sight however long the rest is. */
const foot = (title, body) => panel(title, body, { attr: "data-td-foot" });
const plus = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
/** Put off to a day of their own, with nothing said about it. */
const later = (row, o) => (row.done || row.only || !o.today ? "" : `<details class="td-later"><summary class="ws-btn">Put it off</summary><div class="td-do">${[["Tomorrow", 1], ["Next week", 7], ["In a month", 28]].map(([words, n]) => `<button type="button" class="ws-btn" data-td-press="${esc(JSON.stringify({ do: "until", day: plus(o.today, n) }))}">${words}</button>`).join("")}<form class="td-do" data-td-later><label>Or on <input type="date" name="day" required min="${plus(o.today, 1)}"></label><button type="submit" class="ws-btn">Save the day</button></form></div></details>`);
const saidPanel = (row, o, title = "What did they say?") => (row.done?.state === "handled" ? "" : foot(title, `<div class="td-do">${ANSWERS[row.pane].filter((a) => a.words !== row.done?.said).map((a) => `<button type="button" class="ws-btn" data-td-press="${esc(JSON.stringify({ do: "heard", said: a.key }))}">${esc(a.words)}</button>`).join("")}${later(row, o)}</div>${row.work.last && !row.done ? `<p class="td-q">On ${dayShort(row.work.last.day, o.today)} they said: ${esc(row.work.last.said)}.</p>` : ""}`));

// ── a new price ──
export const startOf = (p) => { const to = p.set ?? p.keep ?? (p.was ? Math.ceil((p.sell * p.cost * 100) / p.was) / 100 : p.sell); return Math.max(p.sell, Math.round(to * 100) / 100); };
/** What a new price is worked out from: how many went at the price now. Those on another price are said, and not in the sum. */
const soldSaid = (p) => (!p.at ? `You sell it at ${each(p.sell)} now.` : p.at < p.year ? `Of ${num(p.year)} sold in the last year, ${num(p.at)} went to customers at ${each(p.sell)}.` : `You sold ${num(p.year)} in the last year at ${each(p.sell)}.`);
export function priceNow(p, x) {
  const most = Math.max(topOf(p), x), was = p.was ?? p.cost, up = p.cost - was, keep = x - p.cost, more = (x - p.sell) * (p.at ?? 0);
  return `<div class="td-stack" role="img" aria-label="${esc(`Of ${each(x)}, it costs you ${each(p.cost)} and you keep ${each(keep)}`)}"><i class="is-was" style="width:${pct((was / most) * 100)}"><span>${each(was)}</span></i>${up > 0 ? `<i class="is-rise" style="width:${pct((up / most) * 100)}"></i>` : ""}<i class="is-keep" style="width:${pct((Math.max(0, keep) / most) * 100)}">${keep / most > 0.12 ? `<span>${each(keep)}</span>` : ""}</i></div>`
    + `<p class="td-two">${up > 0 ? `<span class="is-up">Cost ${each(was)}, up ${each(up)}</span><span><b>You keep ${each(keep)}</b>, ${each((p.before ?? p.sell) - was)} before</span>` : `<span>Costs you ${each(p.cost)}</span><span><b>You keep ${each(keep)}</b>, ${each(p.sell - p.cost)} now</span>`}</p>`
    + `<p class="td-more">${keep <= 0 ? `<b class="is-up">Under what it costs you.</b>` : more >= 1 ? `${soldSaid(p)} If they buy the same, ${each(x)} brings <b>${usd(more)} more a year</b>.` : soldSaid(p)}</p>`;
}
export const topOf = (p) => Math.ceil(Math.max(p.sell * 1.2, startOf(p) * 1.05) * 100) / 100;
export const priceIn = (row, st, p) => { const t = st.typed?.[row.id]?.[p.key]; return t == null ? { price: st.prices[row.id]?.[p.key] ?? startOf(p) } : readPrice(t, p.sell); };
/** What is wrong with the price typed, and the yes it waits for where it is only far away. */
export const priceSaid = (r) => (r.say ? `${esc(r.say)}${r.far ? ` <button type="button" class="ws-btn" data-td-sure>Yes, ${cents(r.price)}</button>` : ""}` : "");
function pricePanel(row, st, o) {
  const items = row.work.items, one = items.length === 1, bad = items.some((p) => priceIn(row, st, p).say);
  return panel(one ? "Set the new price" : `Set the new prices on ${items.length} items`, items.map((p) => { const x = st.prices[row.id]?.[p.key] ?? startOf(p), r = priceIn(row, st, p), typed = st.typed?.[row.id]?.[p.key]; return `<div class="td-pi" data-td-price="${esc(p.key)}"><p class="td-pn">${named(p)}</p><div data-td-pic${r.say ? " hidden" : ""}>${priceNow(p, x)}</div>`
    + `<div class="td-move"><button type="button" class="ws-btn" data-td-step="-0.05" aria-label="Down 5 cents">−</button><input type="range" min="${p.sell}" max="${topOf(p)}" step="0.01" value="${x}" data-td-slide aria-label="New price for ${esc(p.name)}"><button type="button" class="ws-btn" data-td-step="0.05" aria-label="Up 5 cents">+</button><label class="td-big">$<input inputmode="decimal" autocomplete="off" value="${esc(typed ?? x.toFixed(2))}" data-td-typed aria-label="New price for ${esc(p.name)}, typed"${r.say ? ' aria-invalid="true"' : ""}></label></div><p class="td-bad" role="alert" data-td-bad>${priceSaid(r)}</p></div>`; }).join(""), { attr: "data-td-prices" })
    + `<div class="td-go" data-td-foot><button type="button" class="ow-yes" data-td-use${bad ? " disabled" : ""}>${one ? "Use this price" : "Use these prices"}</button>${later(row, o)}</div>`;
}
function buyersPanel(row) {
  return row.work.items.filter((p) => p.buyers.length).map((p) => {
    const line = (b) => `<tr><td>${named(b)}</td><td>${each(b.pays)}${b.agreed ? " <em>agreed</em>" : ""}</td><td>${num(b.qty)}</td></tr>`, table = (l, head) => `<table class="td-t">${head ? `<thead><tr><th>${esc(row.work.items.length > 1 ? p.name : "Customer")}</th><th>Pays</th><th>In a year</th></tr></thead>` : ""}<tbody>${l.map(line).join("")}</tbody></table>`;
    return panel(row.work.items.length > 1 ? "" : "Who buys it", table(p.buyers.slice(0, 4), true) + (p.buyers.length > 4 ? `<details class="td-rest"><summary>${p.many - 4} more</summary>${table(p.buyers.slice(4), false)}</details>` : ""), { flush: true });
  }).join("");
}

// ── each kind of row ──
const ticked = (row, st) => row.work.invoices.filter((i) => !(st.off[row.id] ?? []).includes(i.key));
const paper = (w, title) => `<div class="td-paper"><b>${esc(w.no ? `Bill ${w.no}` : "A bill")}</b><span>${esc(title)}</span><table class="td-t"><tbody>${w.lines.map((l) => `<tr><td>${l.qty == null ? "" : `${num(l.qty)} x `}${esc(l.item)}</td><td>${cents(l.usd)}</td></tr>`).join("")}<tr><th>Total</th><th>${cents(w.total)}</th></tr></tbody></table></div>`;
const usualOrder = (row) => (row.work.usual.length ? panel("Their usual order", `<table class="td-t"><tbody>${row.work.usual.map((u) => `<tr><td>${named(u)}</td><td>${num(u.qty)}</td></tr>`).join("")}</tbody></table>`, { flush: true }) : "");
const bought = (row, st, o) => panel("What they bought from you", months(row.work.months, true)) + notePanel(row, st, o) + saidPanel(row, o) + usualOrder(row);
const many = (n, one) => `${num(n)} ${one}${n === 1 ? "" : "s"}`, sum = (xs) => xs.reduce((t, x) => t + x.usd, 0);
const PANES = {
  quiet: bought,
  talk: bought,
  supply: (row, st, o) => { const w = row.work; return panel("What you bought from them", (w.item ? `<p class="td-pn">${esc(w.item.name)}${w.item.on_hand == null ? "" : `: ${num(Math.max(0, w.item.on_hand))} on hand`}</p>` : "") + months(w.months, true)) + notePanel(row, st, o) + saidPanel(row, o)
    + (w.buys.length ? panel(w.item ? "The last time" : "What you buy most", `<table class="td-t"><tbody>${w.buys.map((b) => `<tr><td>${named(b)}</td><td>${b.qty == null ? "" : num(b.qty)}</td><td>${dayShort(b.day, o.today)}</td><td>${b.cost == null ? "" : `${each(b.cost)} each`}</td></tr>`).join("")}</tbody></table>`, { flush: true }) : ""); },
  unpaid: (row, st, o) => { const w = row.work, on = ticked(row, st), old = w.invoices.reduce((m, i) => Math.max(m, i.days), 0);
    return (w.usual ? panel("Days to pay you", bars([["Usually", many(w.usual, "day"), w.usual], [`By ${dayShort(w.files_to, o.today)}`, many(old, "day"), old]])) : "")
      + panel(`${many(w.invoices.length, "invoice")} ${w.invoices.every((i) => i.due) ? "past due" : "past their usual"}, ${cents(sum(w.invoices))}`, `<div class="td-some" tabindex="0" role="group" aria-label="The invoices past due"><table class="td-t is-tick"><tbody>${w.invoices.map((i) => `<tr><td><label><input type="checkbox" data-td-inv="${esc(i.key)}"${on.includes(i) ? " checked" : ""}><span class="sr-only">In the note: invoice ${esc(i.no ?? "")}</span></label></td><td>${named({ href: i.href, name: i.no ? `Invoice ${i.no}` : "Invoice" })}</td><td>${i.due ? `Due ${dayShort(i.due, o.today)}` : dayShort(i.day, o.today)}</td><td>${i.late == null ? many(i.days, "day") : `${many(i.late, "day")} late`}</td><td>${cents(i.usd)}${i.off ? `<small>after ${cents(i.off)} credited</small>` : ""}</td></tr>`).join("")}</tbody></table></div>`, { flush: true })
      + notePanel(row, st, o) + saidPanel(row, o)
      + (w.later.length ? panel(`Not past due yet, and not in the note: ${cents(sum(w.later))}`, `<table class="td-t"><tbody>${w.later.map((i) => `<tr><td>${named({ href: i.href, name: i.no ? `Invoice ${i.no}` : "Invoice" })}</td><td>${i.due ? `Due ${dayShort(i.due, o.today)}` : dayShort(i.day, o.today)}</td><td>${cents(i.usd)}</td></tr>`).join("")}</tbody></table>`, { flush: true }) : ""); },
  dropped: (row, st, o) => { const w = row.work; return panel(`How many they bought, month by month`, `<p class="td-pn">${named({ href: w.href, name: w.item })}</p>${months(w.months, false)}`) + notePanel(row, st, o) + saidPanel(row, o) + (w.price && w.cost ? panel("What they paid last, and what it costs you now", bars([["Costs you now", cents(w.cost), w.cost], [`Paid ${dayShort(w.priced, o.today)}`, cents(w.price), w.price]], false)) : ""); },
  cost_up: (row, st, o) => (row.done?.state !== "handled" ? pricePanel(row, st, o) : "") + buyersPanel(row),
  not_arrived: (row, st, o) => { const w = row.work, at = w.usual ? (w.usual / Math.max(w.waited, w.usual)) * 100 : 0, over = w.usual && w.waited > w.usual;
    return panel(w.no ?? "The order", `<div class="td-line" role="img" aria-label="${esc(`Ordered ${dayShort(w.ordered, o.today)}${w.due ? `, usually here by ${dayShort(w.due, o.today)}` : ""}, day ${w.waited} on ${dayShort(w.to, o.today)}`)}"><i class="${over || !w.usual ? "is-late" : "is-open"}"></i>${w.usual ? `<i class="is-usual" style="width:${pct(over ? at : (w.waited / w.usual) * 100)}"></i>` : ""}<span class="is-first">Ordered ${dayShort(w.ordered, o.today)}</span>${w.due ? `<span class="is-due" style="left:${pct(Math.min(at, 62))}">Usually here by ${dayShort(w.due, o.today)}</span>` : ""}<span class="is-last">${dayShort(w.to, o.today)}, day ${num(w.waited)}</span></div>`)
      + panel("What was on it", `<div class="td-some" tabindex="0" role="group" aria-label="What was on the order"><table class="td-t"><tbody>${w.lines.map((l) => `<tr><td>${named(l)}</td><td>${l.qty == null ? "" : num(l.qty)}</td></tr>`).join("")}</tbody></table></div>`, { flush: true })
      + notePanel(row, st, o)
      + (row.done?.state === "handled" ? "" : foot("What's happening with it?", `<div class="td-do"><button type="button" class="ws-btn" data-td-press='{"do":"came"}'>It came</button><button type="button" class="ws-btn" data-td-press='{"do":"canceled"}'>Mark it canceled</button><form class="td-do" data-td-day><label>Coming on <input type="date" name="day" required min="${esc(o.today)}" value="${esc(w.expected && w.expected >= o.today ? w.expected : "")}"></label><button type="submit" class="ws-btn ws-btn-1">Save the day</button></form></div>`)); },
  billed_twice: (row, st, o) => { const w = row.work; return `<div class="td-papers">${paper(w, `First time, ${dayShort(w.day, o.today)}`)}${paper(w, `Second time, ${dayShort(w.again, o.today)}`)}</div>` + (row.done?.state === "handled" ? "" : notePanel(row, st, o)) + (fixPanel(row, o, "Did they take the second one off?", "Yes, it's put right") ?? foot("How many deliveries came?", `<div class="td-do"><button type="button" class="ws-btn ws-btn-1" data-td-press='{"do":"wrong"}'>One, I'll pay it once</button>${row.answer ? `<button type="button" class="ws-btn" data-td-press='{"do":"fine"}'>Two, both are right</button>` : ""}${later(row, o)}</div>`)); },
};
/** One said to be wrong: is it put right yet? Null while nobody has said. Not yet keeps it for another two weeks. */
const fixPanel = (row, o, ask, yes) => (row.done?.state === "handled" ? "" : row.work.wrong ? foot(ask, `<div class="td-do"><button type="button" class="ws-btn ws-btn-1" data-td-press='{"do":"right"}'>${yes}</button>${row.done ? "" : `<button type="button" class="ws-btn" data-td-press='{"do":"wrong"}'>Not yet</button>`}</div><p class="td-q">Kept since ${dayShort(row.work.wrong.day, o.today)} on ${named(row.work.wrong)}.</p>`) : null);
/** Is a line drawn beside its usual? One that can't be is said in words where the picture would be, and not again under it. */
const drawn = (l) => Boolean((l.what === "price" && l.was) || (l.what === "qty" && l.usual));
/** A line that looks wrong: what is on it beside what is usual for them. */
function linePane(row, st, o) {
  const l = row.work.line, buy = row.kind === "cost_off", price = l.what === "price" && l.was, qty = l.what === "qty" && l.usual;
  return panel(l.item, (price ? bars([[l.own ? `Last ${l.times} times` : "Others paid", cents(l.was), l.was], [l.no ? `${buy ? "Bill" : "Invoice"} ${l.no}` : dayShort(l.day, o.today), cents(l.each), l.each]]) : qty ? bars([["Usually", num(l.usual), l.usual], [l.no ? `${buy ? "Bill" : "Invoice"} ${l.no}` : dayShort(l.day, o.today), num(l.qty), l.qty]]) : `<p>${esc(row.says ?? "")}</p>`))
    + (row.work.note && row.done?.state !== "handled" ? notePanel(row, st, o) : "") + (fixPanel(row, o, buy ? "Did they put it right?" : "Is it fixed in your accounting?", "Yes, it's put right") ?? foot("Which is it?", `<div class="td-do"><button type="button" class="ws-btn ws-btn-1" data-td-press='{"do":"wrong"}'>${buy ? (price ? `It should be ${cents(l.was)}` : "It's wrong") : price ? `It should be ${cents(l.was)}, I'll fix it` : "It's wrong, I'll fix it"}</button>${row.answer ? `<button type="button" class="ws-btn" data-td-press='{"do":"fine"}'>${price ? `${cents(l.each)} is right` : esc(row.answer.yes)}</button>` : ""}${later(row, o)}</div>`));
}
/** What needs somebody in a piece of software of theirs (lib/software.js needsToday): why, by when, and the step that moves it on. */
const appWork = (row, o) => panel(row.why, (row.note && !row.done ? `<p data-td-note>${esc(row.note)}</p>` : "") + (row.day && !row.told ? `<p${row.late && !row.done ? ' class="is-up"' : ""}>${row.past ? `Its day has passed: ${dayShort(row.day, o.today)}.` : row.late ? `Due ${dayShort(row.day, o.today)}. The work ends after that.` : `${dayShort(row.day, o.today)}.`}</p>` : "") + `<div class="td-do">${row.done ? "" : row.acts.map((a, i) => `<button type="button" class="ws-btn${i ? "" : " ws-btn-1"}" data-td-act="${i}">${esc(a.name)}</button>`).join("")}<a class="ws-btn" href="${esc(row.href)}">Open it</a></div>`);
/** A row whose work is done on its own page, or that is only handled or not. */
const plain = (row, o) => (row.pic ? panel("How long it has been", bars(row.pic)) : "") + (row.done || !row.act ? "" : panel(row.act, `<div class="td-do"><button type="button" class="ws-btn ws-btn-1" data-td-press='{"do":"done"}'>I've handled this</button>${later(row, o)}</div>`));

/** A row of one of their lists: its own figures, and the work its kind of thing asks for (lib/row_work.js). */
const figures = (row, o) => panel(row.list ? "On this list" : "What is known", `<dl class="td-dl">${row.columns.map((c, i) => (row.cells[i] == null || row.cells[i] === "" ? "" : `<div><dt>${esc(c.label)}</dt><dd>${esc(cellSaid(row.cells[i], c, o.today))}</dd></div>`)).join("")}</dl>${row.worked ? `<p class="by-ai-w" data-worked>${esc(row.worked)}</p>` : ""}`);
const listWork = (row, o) => figures(row, o) + (row.done ? "" : row.form ? panel(row.form.label, workForm({ ...row.form, on: true }, row.title)) : row.link ? `<div class="td-go"><a class="ow-yes" href="${esc(row.link.href)}">${esc(row.link.label)}</a></div>` : "");

const DONE = (row, o) => { const d = row.done; return `<div class="td-ok${d.state === "waiting" ? " is-wait" : ""}">${tile(d.state === "waiting" ? "calendar" : "check")}<div><b>${esc(d.said)}</b>${!d.until ? "" : row.only ? `<span>Back here ${dayShort(d.until, o.today)}</span>` : `<label>Back here <input type="date" value="${esc(d.until)}" data-td-until></label>`}</div>${(row.only && !d.mine) || (row.pane === "app" && !d.undo) ? "" : `<button type="button" class="ws-btn" data-td-undo>Undo</button>`}</div>`; };

/** From a gap to the lines of their own files it came from. */
const back = (row) => (row.href && !row.only ? `<a href="${esc(`${row.href}&trail=1`)}">Follow it back to your files</a>` : "");

// ── a gap, to its owner: what is known, then the one button, with the way back to their files beside it ──
const WORTH = { quiet: "Bought in the last year", talk: "Bought in the last year", dropped: "Bought of it in their last year", cost_up: "A year, if prices stay put" };
const upper = (t) => `${t.slice(0, 1).toUpperCase()}${t.slice(1)}`;
/** What is known of one gap, as [name, said]: its own two or three figures, and what it is worth last. */
function factsOf(row, o) {
  const w = row.work, day = (d) => dayShort(d, o.today), l = w?.line, out = [];
  if (l) out.push(...(l.no ? [[row.kind === "cost_off" ? "Bill" : "Invoice", `${l.no}, ${day(l.day)}`]] : [["Day", day(l.day)]]), ["Item", l.item], ...(l.what === "price" && l.was ? [[l.own ? "Before" : "Others paid", cents(l.was)], ["On this one", cents(l.each)]] : l.what === "qty" && l.usual ? [["Usually", num(l.usual)], ["On this one", num(l.qty)]] : []));
  else if (row.pane === "unpaid" && w) out.push(["Invoices", `${num(w.invoices.length)} ${w.invoices.every((i) => i.due) ? "past due" : "past their usual"}`], ...(w.usual ? [["They usually pay in", many(w.usual, "day")]] : []), [`The oldest had waited, by ${day(w.files_to)}`, many(w.invoices.reduce((m, i) => Math.max(m, i.days), 0), "day")]);
  else if (row.pane === "not_arrived" && w) out.push(...(w.no ? [["Order", w.no]] : []), ["Ordered", day(w.ordered)], ...(w.due ? [["Usually here by", day(w.due)]] : []), ["Waiting", many(w.waited, "day")]);
  else if (row.pane === "billed_twice" && w) out.push(...(w.no ? [["Bill", w.no]] : []), ["First time", day(w.day)], ["Second time", day(w.again)], ["Lines", num(w.lines.length)]);
  else out.push(...(row.pic ?? []).map(([name, said]) => [name, said]));
  if (row.worth) out.push([WORTH[row.kind] ?? upper(row.stake || "At stake"), usd(row.worth), true]);
  return out;
}
/** The one filled button: Build it, or the way to what their LLM already wrote for it. */
const main = (row, o) => (o.wrote ? `<a class="ow-yes" href="${esc(pieceAt(o.wrote.id, o.wrote.newer))}">${o.wrote.on ? "Open" : "Try"} ${esc(o.wrote.name)}</a>` : buildButton({ id: row.id, title: row.title }, { main: true }));
/** The parts there were before, quiet: nothing among them is filled, since the one filled button is Build it. */
const quietly = (html) => html.replace(/\b(ws-btn) ws-btn-1\b/g, "$1").replace(/class="ow-yes"/g, 'class="ow-save"');
const gapPane = (row, st, o, body, last) => {
  const facts = factsOf(row, o);
  return `${row.done ? DONE(row, o) : ""}<section class="td-gap" data-gap-row>${row.team && !row.done ? `<p class="td-team" data-team-said>${esc(row.team.line)}.</p>` : ""}${row.says ? `<p class="td-gs">${esc(row.says)}</p>` : ""}${facts.length ? `<dl class="td-facts">${facts.map(([name, said, big]) => `<div><dt>${esc(name)}</dt><dd>${big ? `<b>${esc(said)}</b>` : esc(said)}</dd></div>`).join("")}</dl>` : ""}${notesHtml(row.doubts ?? [], { may: true })}<div class="td-do" data-td-main>${main(row, o)}${back(row)}</div></section>`
    + (`<details data-td-hand${st.hand?.[row.id] ? " open" : ""}><summary>${esc(row.act || "What you can do yourself")}</summary>${quietly(body)}${last ? panel("From your own files", last) : ""}</details>`);
};

/** What is missing: what they said in full, or what the sheet they keep by hand proves, then the one filled button, for the owner: only they have something built (docs/build/GAPS.md). */
const missingPane = (row, o) => thingHead({ mark: tile(row.icon ?? "words", "l"), title: row.title })
  + `<div data-td-pane="${esc(row.id)}"><section class="td-gap" data-gap-row>${row.says ? `<p class="td-gs">${esc(row.says)}</p>` : ""}${row.all ? `<p class="td-gs">${esc(row.all)}</p>` : ""}`
  + `${row.facts?.length ? `<dl class="td-facts">${row.facts.map(([name, said]) => `<div><dt>${esc(name)}</dt><dd>${esc(said)}</dd></div>`).join("")}</dl>` : ""}${o.owner || row.href ? `<div class="td-do" data-td-main>${o.owner ? main(row, o) : ""}${row.href ? `<a class="ws-btn" data-td-open href="${esc(row.href)}">Open ${esc(row.name)}</a>` : ""}</div>` : ""}</section></div>`;

export function pane(row, st, o = {}) {
  if (row.pane === "gap") return missingPane(row, o);
  const body = row.pane === "app" ? appWork(row, o) : row.pane === "list" ? listWork(row, o) : row.work?.line ? linePane(row, st, o) : row.work && Object.hasOwn(PANES, row.pane) ? PANES[row.pane](row, st, o) + (row.list ? figures(row, o) : "") : plain(row, o);
  const gap = o.owner && !row.only && !row.list && row.pane !== "app";
  const says = row.says && !(row.work?.line && !drawn(row.work.line)) ? `<p>${esc(row.says)}</p>` : "";
  const files = `${gap ? "" : notesHtml(row.doubts ?? [], { may: !row.only }) + says}${gap && row.href ? `<p><a data-td-open href="${esc(row.href)}">Open ${esc(row.name)}</a></p>` : ""}${row.touches?.length ? `<ul class="td-from">${row.touches.slice(0, 3).map((t) => `<li><a href="${esc(t.href)}">${kindTile(t.thing, "s")}${esc(t.title)}</a></li>`).join("")}</ul>` : ""}${!gap && back(row) ? `<p>${back(row)}</p>` : ""}`;
  const watched = row.built && !row.list && !row.only ? `<p>You have software watching this: <a href="${esc(buildHref(row.built))}">${esc(row.built)}</a>.</p>` : "", last = row.pane === "app" ? "" : files + watched;
  return thingHead({ mark: row.pane === "app" ? tile(row.icon, "l") : row.list && row.pane === "list" ? kindTile(row.icon, "l") : tile(row.icon, "l"), title: gap ? row.title : row.name, sub: gap ? `${NAMED[row.kind] ?? ""}` : [["list", "app"].includes(row.pane) ? row.sub : `${row.list ? (row.ai ? aiText(row.list) : row.list) : NAMED[row.kind]}.`, row.worth ? `${usd(row.worth)} ${row.stake}.` : ""].filter(Boolean).join(" "), href: gap ? null : row.href })
    + `<div data-td-pane="${esc(row.id)}">${gap ? gapPane(row, st, o, body, last) : `${row.done ? DONE(row, o) : ""}${body}${last ? panel(row.only ? "From the business's files" : "From your own files", last) : ""}`}</div>`;
}
export { listTile };
