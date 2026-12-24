/**
 * What this month came to, drawn (docs/build/MONTH.md; lib/month.js works it out): the page that prints, in the frame of
 * a document (lib/document_page.js), every figure opening the rows behind it on screen and standing alone on paper;
 * Today's card in the first days of a new month; and the link from Build. Today is drawn in the browser, so nothing
 * here needs a server. Pure: figures in, a string out.
 *
 *   monthScreen(m, { business })   the page; m null for someone it is hidden from
 *   monthCardHtml(card)            Today's card, or "" when there is none
 *   monthLink                      Built's way in
 */
import { BY_AI, tile } from "./icons.js";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = (m) => MONTH[+m.slice(5, 7) - 1], monthSaid = (m) => `${monthName(m)} ${m.slice(0, 4)}`;
const day = (iso) => `${monthName(iso).slice(0, 3)} ${+iso.slice(8, 10)}`, dayLong = (iso) => `${monthName(iso)} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const n = (x) => x.toLocaleString("en-US");
/** Whole dollars; a sum or a row under a hundred keeps its cents. */
const usd = (v) => { const c = Math.abs(v) < 100 && v % 1 ? 2 : 0; return `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: c, maximumFractionDigits: c })}`; };
const count = (x, one, many = `${one}s`) => `${n(x)} ${x === 1 ? one : many}`;
const and = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "");
/** The most rows a figure opens: the list itself holds the rest. */
const SHOWN = 100;

/** A figure and the rows behind it. The rows are for the screen: on paper the figure stands alone. */
function fig(words, rows, note = () => "", one = "") {
  if (!rows.length) return `<p class="mo-fig">${words}</p>`;
  return `<details class="mo-fig"${one}><summary>${words}</summary><ul class="mo-rows">${rows.slice(0, SHOWN).map((r) => `<li><a href="${esc(r.href)}">${esc(r.title)}</a>${r.usd != null ? ` <span class="ws-num">${esc(usd(r.usd))}</span>` : ""}${note(r)}</li>`).join("")}${rows.length > SHOWN ? `<li>And ${n(rows.length - SHOWN)} more.</li>` : ""}</ul></details>`;
}
/** In a table the rows open over the page, one figure at a time, so the columns stay where they were. */
const cell = (rows, note) => `<td class="ws-num">${rows.length ? fig(`<span class="mo-n">${n(rows.length)}</span>`, rows, note, ' name="mo-cell"') : "0"}</td>`;
const part = (h, body, cls = "") => (body ? `<section class="dc-part mo-part${cls}"><h3>${esc(h)}</h3>${body}</section>` : "");
const table = (heads, rows) => `<div class="dc-wide"><table class="dc-table mo-table"><thead><tr>${heads.map((h, i) => `<th scope="col"${i ? ' class="ws-num"' : ""}>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
const small = (words) => (words ? `<p class="mo-how">${words}</p>` : "");

function moneyPart(m) {
  const x = m.money, month = monthName(m.month);
  if (!x) return "";
  if (!x.known) return part("Paid", `<p>Your files don't say which invoices were paid, so that isn't on this page. Send an invoice export with a paid date column, or your open invoices report, and it starts from that day.</p>`);
  const on = x.lists.length > 3 ? `${n(x.lists.length)} of your lists` : and(x.lists.map(esc));
  const when = (r) => ` <span class="mo-when">${r.day ? `paid ${esc(day(r.day))}` : "paid, no day given"}</span>`;
  const again = (r) => ` <span class="mo-when">${r.state === "paid" ? "paid again since" : r.state === "credited" ? "credited since" : r.state === "gone" ? "no longer in your files" : "still open"}</span>`;
  return part("Paid", (x.paid.length ? fig(`Invoices that were on ${on} and have since been paid: <b>${n(x.paid.length)}</b>, <b>${esc(usd(x.paidUsd))}</b>`, x.paid, when) : `<p class="mo-fig">No invoice that was on ${on} was shown as paid in ${m.over ? "this month's files" : "the files so far this month"}.</p>`)
    + (x.back.length ? fig(`Shown as paid, then open again: <b>${n(x.back.length)}</b>, <b>${esc(usd(x.backUsd))}</b>`, x.back, again) : "")
    + (x.credited.length ? fig(`Credited in full, so not counted as paid: <b>${n(x.credited.length)}</b>`, x.credited.map((r) => ({ ...r, usd: null }))) : "")
    + small(`How this is counted: from the files that reached Hubris in ${esc(month)}. The invoice was on a list and not yet paid, and ${m.over ? "the last of those files shows" : "your latest file shows"} it paid. Each is counted once however many lists it was on, at its full amount less any credit on it. One paid in part still counts as open.`));
}

function workPart(m) {
  const w = m.work;
  if (!w) return "";
  const list = (r) => ` <span class="mo-when">${esc(r.list)}</span>`;
  const figures = [w.given.length ? fig(`Given to someone, or taken: <b>${n(w.given.length)}</b>`, w.given, (r) => ` <span class="mo-when">${esc(and([...r.had.values()].map((p) => p.name)))}, ${esc(r.list)}</span>`) : "",
    w.done.length ? fig(`Marked done: <b>${n(w.done.length)}</b>`, w.done, list) : "", w.closed.length ? fig(`Closed by your files: <b>${n(w.closed.length)}</b>`, w.closed, list) : "",
    w.back.length ? fig(`Came back after closing: <b>${n(w.back.length)}</b>`, w.back, list) : ""].join("");
  const lists = w.lists.length > 1 ? table(["By list", "Given out", "Marked done", "Closed by files"], w.lists.map((l) => `<tr><th scope="row">${named(m, l.name)}</th>${cell(l.given)}${cell(l.done)}${cell(l.closed)}</tr>`)) : "";
  const people = w.people.length ? table(["By person", "Had", "Marked done"], w.people.map((p) => `<tr><th scope="row">${esc(p.name)}</th>${cell(p.had, list)}${cell(p.done, list)}</tr>`)) : "";
  return part("Worked", figures + lists + people + small([w.both ? `${n(w.both)} ${w.both === 1 ? "was" : "were"} marked done and then closed by your files, and ${w.both === 1 ? "is" : "are"} in both counts.` : "", w.people.length ? "People are by name. A row that changed hands is under each who had it." : ""].filter(Boolean).join(" ")));
}

/** Marked where the name is their AI's own words. */
const named = (m, name) => `${esc(name)}${m.by_ai?.includes(name) ? BY_AI : ""}`;
const NAMES = { total_usd: "total", open_usd: "open", left_usd: "left to pay", amount_usd: "amount" };
const said = (p) => NAMES[p] ?? p.replace(/_usd$/, "").replace(/_/g, " ");
function openPart(m) {
  if (!m.lists.length) return "";
  const later = [...new Set(m.lists.map((l) => l.since).filter(Boolean))], rows = m.lists.map((l) => {
    const name = `<th scope="row">${l.href ? `<a href="${esc(l.href)}">${esc(l.name)}</a>${m.by_ai?.includes(l.name) ? BY_AI : ""}` : esc(l.name)}${l.since && later.length > 1 ? `<span class="mo-when"> from ${esc(day(l.since))}</span>` : ""}${l.changed ? '<span class="mo-when"> counted again from when it was changed</span>' : ""}</th>`;
    if (l.long) return `<tr>${name}<td class="ws-num" colspan="3">Too long to follow row by row</td><td class="ws-num">${n(l.long)}</td><td></td></tr>`;
    return `<tr>${name}<td class="ws-num">${n(l.began.length)}</td>${cell(l.came)}${cell(l.left)}${cell(l.still)}<td class="ws-num">${l.usd != null ? `${esc(usd(l.usd))} <span class="mo-when">${esc(said(l.column))}</span>` : ""}</td></tr>`;
  });
  const o = m.owing, total = o ? fig(`Invoices still open on these lists: <b>${n(o.n)}</b>, <b>${esc(usd(o.usd))}</b>${o.credits ? `, after ${count(o.credits, "credit")}` : ""}`, o.rows) : "";
  return part(m.over ? `Still open going into ${monthName(m.later ?? next(m.month))}` : "Still open today", total + table(["List", "At the start", "Came on", "Left", "Still on it", "Comes to"], rows)
    + small([later.length === 1 ? `Counted from ${esc(day(later[0]))}, the first day Hubris followed ${m.lists.length === 1 ? "this list" : "these lists"} row by row.` : "", o ? `${o.twice ? "An invoice on two lists is in the total once. " : ""}An invoice paid in part is here at its full amount.` : ""].filter(Boolean).join(" ")));
}
const next = (m) => (m.slice(5, 7) === "12" ? `${+m.slice(0, 4) + 1}-01` : `${m.slice(0, 5)}${String(+m.slice(5, 7) + 1).padStart(2, "0")}`);

/** Rows past these fold away on screen, and the page says how many: a page of files is no use on paper. */
const LINES = 8;
function lines(items) {
  const li = (xs) => `<ul class="mo-l">${xs.map((x) => `<li>${x}</li>`).join("")}</ul>`;
  return items.length ? li(items.slice(0, LINES)) + (items.length > LINES ? `<details class="mo-fig"><summary>And ${n(items.length - LINES)} more</summary><div class="mo-rows">${li(items.slice(LINES))}</div></details>` : "") : "";
}
const builtPart = (m) => part("Built and changed", lines(m.built.map((b) => `<span class="mo-day">${esc(day(b.day))}</span> ${esc(b.by)} ${esc(b.words)} ${b.name ? `<b>${named(m, b.name)}</b>` : ""}`)));
function camePart(m) {
  const files = lines(m.files.map((f) => `<span class="mo-day">${esc(day(f.day))}</span> ${esc(f.kind)}: <b>${esc(f.name || "a file")}</b>${f.lines ? `, ${count(f.lines, "line")}` : ""}, sent by ${esc(f.by === "The owner" ? "the owner" : f.by)}`));
  const more = [m.papers ? `${count(m.papers, "paper")} read` : "", m.live ? `your drop folder read ${m.live === 1 ? "once" : `${n(m.live)} times`} with something new` : "", m.out ? `${count(m.out, "file")} taken back out` : ""].filter(Boolean);
  return part("Came in", files + (more.length ? `<p class="mo-fig">${esc(more.join(", ").replace(/^./, (c) => c.toUpperCase()))}.</p>` : ""));
}
const madePart = (m) => part("Made", lines([...m.made.actions.map((a) => `<b>${n(a.n)}</b> ${esc(a.words)}`), ...m.made.prints.map((p) => `<b>${n(p.n)}</b> ${esc(p.name.toLowerCase())}${p.n === 1 ? "" : "s"} opened to print`)]));
function unopenedPart(m) {
  const u = m.unopened;
  if (!u) return "";
  if (!u.lists.length) return part("Not opened", `<p class="mo-fig">Every list you kept through ${m.over ? "the month" : "these days"} was opened or worked.</p>`);
  const items = u.lists.map((l) => `<li><p>${l.kept ? `<a href="${esc(l.href)}">${esc(l.name)}</a>${m.by_ai?.includes(l.name) ? BY_AI : ""}` : esc(l.name)}<span class="mo-when"> ${l.on ? `${n(l.on)} on it` : "nothing on it"} ${m.over ? "at the month's end" : "now"}</span></p>`
    + (l.kept ? `<div class="ws-actions"><a class="ws-btn" href="${esc(l.change)}">Change it</a><button type="button" class="ws-btn" data-own-drop="${esc(l.name)}">Take it out</button></div>` : '<p class="mo-when">Taken out since.</p>') + "</li>").join("");
  return part("Not opened", `<p class="mo-fig">Nobody opened ${u.lists.length === 1 ? "this list" : `these ${n(u.lists.length)} lists`} or worked a row on ${u.lists.length === 1 ? "it" : "them"}, of the ${n(u.of)} you kept long enough to tell.</p><ul class="mo-un">${items}</ul>`
    + small("Today shows a list's first rows without opening it, and that isn't logged. If you read one there, keep it."));
}

export function monthScreen(m, { business = "" } = {}) {
  const wrap = (body) => `<section class="ob" data-room-body="business">${body}</section>`;
  if (!m) return wrap(`<p class="ws-empty">What a month came to is hidden for your role. The owner can change that in Settings, under Your people.</p>`);
  const title = `What ${monthSaid(m.month)} came to`, at = (month, words) => (month ? `<a class="ws-btn" href="#business?month=${month}">${words}</a>` : "");
  const through = m.to ? `Files through ${dayLong(m.to)}` : "";
  const body = moneyPart(m) + workPart(m) + openPart(m) + builtPart(m) + camePart(m) + madePart(m) + unopenedPart(m);
  const none = !m.lists.length && !m.money ? `<p class="mo-how">What came onto your lists and what was paid isn't here: Hubris began following lists row by row after this month, or no list was kept.</p>` : "";
  return wrap(`<p class="ow-said" role="status" aria-live="polite" data-yours-said></p><div class="dc mo"><p class="om-back"><a href="#built">← Built</a></p><div class="dc-desk">`
    + `<article class="dc-paper" data-doc="${esc(`${business ? `${business} ` : ""}${m.month}`)}" aria-label="${esc(title)}"><table class="dc-frame" role="presentation"><thead><tr><td></td></tr></thead><tfoot><tr><td>${esc([business, title, through].filter(Boolean).join(" · "))}</td></tr></tfoot><tbody><tr><td>`
    + `<header class="dc-head"><p class="dc-biz">${esc(business)}</p><div><h1>${esc(title)}</h1><p>${m.over ? esc(through) : `So far, to ${esc(dayLong(m.today))}${through ? `. ${esc(through)}` : ""}`}</p></div></header>`
    + (m.empty ? `<p>Nothing was recorded in ${esc(monthSaid(m.month))}.</p>` : body + none) + `</td></tr></tbody></table></article>`
    + `<aside class="ws-card dc-side" aria-label="This page"><header class="ws-card-h"><h2 class="ws-label">This page</h2></header><div class="dc-side-b"><div class="ws-actions">${at(m.earlier, `← ${m.earlier ? monthName(m.earlier) : ""}`)}${at(m.later, `${m.later ? monthName(m.later) : ""} →`)}</div>`
    + `<button type="button" class="ws-btn ws-btn-1" data-doc-print>Print or save as PDF</button><p>Open a figure to see the rows behind it. They stay off the printed page.</p>`
    + `<p>${m.over ? "This month is over, so what it says stays as it is. An invoice your files show paid later is counted in that later month." : "This month is still going. It fills in as your files come and your lists are worked."}</p></div></aside></div></div>`);
}

export function monthCardHtml(c) {
  if (!c) return "";
  const said = [c.paid ? `${count(c.paid.n, "invoice")} that ${c.paid.n === 1 ? "was" : "were"} on your lists ${c.paid.n === 1 ? "has" : "have"} since been paid, ${usd(c.paid.usd)}.` : "", c.done ? `${count(c.done, "row")} marked done.` : "", c.closed ? `${count(c.closed, "row")} closed by your files.` : "", c.owing ? `${count(c.owing.n, "invoice")} still open, ${usd(c.owing.usd)}.` : ""].filter(Boolean).join(" ");
  return `<a class="ws-card ob-open mo-card" href="${esc(c.href)}"><span class="ws-label">What ${esc(monthName(c.month))} came to</span><span class="ob-open-t">${esc(said || "What was built, what came in and what is still open.")}</span><span class="ob-open-go" aria-hidden="true">→</span></a>`;
}
export const monthLink = '<a class="ws-card ob-open" href="#business?month=last">' + tile("star") + '<span class="ws-label">What each month came to</span><span class="ob-open-t">What was worked, what has since been paid, what is still open, and the lists nobody opened. One page a month, to read or print.</span><span class="ob-open-go" aria-hidden="true">→</span></a>';
