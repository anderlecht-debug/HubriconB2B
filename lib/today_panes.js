/**
 * The one row of Today that is open (docs/build/HANDS.md): a picture from their own files, the work already done, then the
 * choice; where it comes from is last. A press is kept by lib/today_press.js.
 *
 *   pane(row, st, { stake })     the right part. row: lib/today_screen.js rowsOf; st: what this person has moved or typed and not
 *                       kept: { notes: { [id]: text }, prices: { [id]: { [item]: price } }, off: { [id]: [invoice] } }
 *   startOf(item)       the price a new one starts from: what keeps the margin they had, never under what they charge
 *   priceNow(item, x)   the picture and the sentence under a price, drawn again while it is moved
 *   mailOf(to, note)    { href, whole }: their own email program with the note in it. A note too long for a link goes in as
 *                       its subject alone (whole: false), and the screen copies the words
 *
 * The words say what a button really does: nothing here is sent by us. Loaded by the browser. Pure.
 */
import { ANSWERS, NAMED, unpaidNote } from "./gap_answers.js";
import { cellSaid, workForm } from "./build_stage.js";
import { buildHref } from "./built_table.js";
import { kindTile, listTile, tile } from "./icons.js";
import { panel, thingHead } from "./three_part.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const usd = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
const cents = (n) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** The price of one, with the part of a cent where there is one: a sum done from it comes to our figure. */
const each = (n) => (Math.abs(n * 100 - Math.round(n * 100)) < 1e-6 ? cents(n) : `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`);
const num = (n) => Math.round(n * 100) / 100 === Math.round(n) ? Math.round(n).toLocaleString("en-US") : n.toLocaleString("en-US");
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const daySaid = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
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
function notePanel(row, st) {
  const w = row.work, body = st.notes[row.id] ?? (row.pane === "unpaid" ? unpaidNote(w, ticked(row, st)) : w.note.body), m = mailOf(w.to, { subject: w.note.subject, body });
  return panel("A note, ready to send", `<textarea class="td-note" data-td-note rows="7" aria-label="The note">${esc(body)}</textarea><div class="td-do">`
    + `<a class="ws-btn ws-btn-1" data-td-mail href="${esc(m.href)}">Open in my email</a><button type="button" class="ws-btn" data-td-copy>Copy it</button>${w.phone ? `<a class="ws-btn" href="tel:${esc(w.phone.replace(/[^\d+]/g, ""))}">Call ${esc(w.phone)}</a>` : ""}</div><p class="td-q" role="status" aria-live="polite" data-td-note-said>${m.whole ? "" : "This note is too long to open in an email. Copy it, then paste it in."}</p>`);
}
const saidPanel = (row, title = "What did they say?") => (row.done?.state === "handled" ? "" : panel(title, `<div class="td-do">${ANSWERS[row.pane].filter((a) => a.words !== row.done?.said).map((a) => `<button type="button" class="ws-btn" data-td-press="${esc(JSON.stringify({ do: "heard", said: a.key }))}">${esc(a.words)}</button>`).join("")}</div>${row.work.last && !row.done ? `<p class="td-q">On ${daySaid(row.work.last.day)} they said: ${esc(row.work.last.said)}.</p>` : ""}`));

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
function pricePanel(row, st) {
  const items = row.work.items, one = items.length === 1;
  return panel(one ? "Set the new price" : `Set the new prices on ${items.length} items`, items.map((p) => { const x = st.prices[row.id]?.[p.key] ?? startOf(p); return `<div class="td-pi" data-td-price="${esc(p.key)}"><p class="td-pn">${named(p)}</p><div data-td-pic>${priceNow(p, x)}</div>`
    + `<div class="td-move"><button type="button" class="ws-btn" data-td-step="-0.05" aria-label="Down 5 cents">−</button><input type="range" min="${p.sell}" max="${topOf(p)}" step="0.01" value="${x}" data-td-slide aria-label="New price for ${esc(p.name)}"><button type="button" class="ws-btn" data-td-step="0.05" aria-label="Up 5 cents">+</button><label class="td-big">$<input inputmode="decimal" autocomplete="off" value="${x.toFixed(2)}" data-td-typed aria-label="New price for ${esc(p.name)}, typed"></label></div></div>`; }).join(""), { attr: "data-td-prices" })
    + `<div class="td-go"><button type="button" class="ow-yes" data-td-use>${one ? "Use this price" : "Use these prices"}</button></div>`;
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
const PANES = {
  quiet: (row, st) => panel("What they bought from you", months(row.work.months, true))
    + (row.work.usual.length ? panel("Their usual order", `<table class="td-t"><tbody>${row.work.usual.map((u) => `<tr><td>${named(u)}</td><td>${num(u.qty)}</td></tr>`).join("")}</tbody></table>`, { flush: true }) : "") + notePanel(row, st) + saidPanel(row),
  unpaid: (row, st) => { const w = row.work, on = ticked(row, st), old = w.invoices.reduce((m, i) => Math.max(m, i.days), 0);
    return (w.usual ? panel("Days to pay you", bars([["Usually", `${num(w.usual)} days`, w.usual], ["Now", `${num(old)} days`, old]])) : "")
      + panel("Still open", `<table class="td-t is-tick"><tbody>${w.invoices.map((i) => `<tr><td><label><input type="checkbox" data-td-inv="${esc(i.key)}"${on.includes(i) ? " checked" : ""}><span class="sr-only">In the note: invoice ${esc(i.no ?? "")}</span></label></td><td>${named({ href: i.href, name: i.no ? `Invoice ${i.no}` : "Invoice" })}</td><td>${daySaid(i.day)}</td><td>${num(i.days)} days</td><td>${cents(i.usd)}</td></tr>`).join("")}</tbody></table>`, { flush: true }) + notePanel(row, st) + saidPanel(row); },
  dropped: (row, st) => { const w = row.work; return panel(`How many they bought, month by month`, `<p class="td-pn">${named({ href: w.href, name: w.item })}</p>${months(w.months, false)}`) + (w.price && w.cost ? panel("What they paid last, and what it costs you now", bars([["Costs you now", cents(w.cost), w.cost], [`Paid ${daySaid(w.priced)}`, cents(w.price), w.price]], false)) : "") + notePanel(row, st) + saidPanel(row); },
  cost_up: (row, st) => (row.done?.state === "handled" ? '<div class="td-do"><a class="ws-btn" href="#business?doc=price_sheet">Print your new prices</a></div>' : pricePanel(row, st)) + buyersPanel(row),
  not_arrived: (row, st, o) => { const w = row.work, at = w.usual ? (w.usual / Math.max(w.waited, w.usual)) * 100 : 0;
    return panel(w.no ?? "The order", `<div class="td-line" role="img" aria-label="${esc(`Ordered ${daySaid(w.ordered)}${w.due ? `, usually here by ${daySaid(w.due)}` : ""}, day ${w.waited} now`)}"><i class="is-late"></i>${w.usual ? `<i class="is-usual" style="width:${pct(at)}"></i>` : ""}<span class="is-first">Ordered ${daySaid(w.ordered)}</span>${w.due ? `<span class="is-due" style="left:${pct(Math.min(at, 62))}">Usually here by ${daySaid(w.due)}</span>` : ""}<span class="is-last">Now, day ${num(w.waited)}</span></div>`)
      + panel("What was on it", `<table class="td-t"><tbody>${w.lines.map((l) => `<tr><td>${named(l)}</td><td>${l.qty == null ? "" : num(l.qty)}</td></tr>`).join("")}</tbody></table>`, { flush: true })
      + (row.done?.state === "handled" ? "" : panel("What's happening with it?", `<div class="td-do"><button type="button" class="ws-btn" data-td-press='{"do":"came"}'>It came</button><button type="button" class="ws-btn" data-td-press='{"do":"canceled"}'>Mark it canceled</button></div><form class="td-do" data-td-day><label>Still coming, on <input type="date" name="day" required min="${esc(o.today)}" value="${esc(w.expected && w.expected >= o.today ? w.expected : "")}"></label><button type="submit" class="ws-btn ws-btn-1">Save the day</button></form>`))
      + notePanel(row, st); },
  billed_twice: (row, st) => { const w = row.work; return `<div class="td-papers">${paper(w, `First time, ${daySaid(w.day)}`)}${paper(w, `Second time, ${daySaid(w.again)}`)}</div>` + (fixPanel(row, "Did they take the second one off?", "Yes, it's put right") ?? panel("How many deliveries came?", `<div class="td-do"><button type="button" class="ws-btn ws-btn-1" data-td-press='{"do":"wrong"}'>One, I'll pay it once</button>${row.answer ? `<button type="button" class="ws-btn" data-join="${esc(row.answer.key)}" data-join-yes="1">Two, both are right</button>` : ""}</div>`)) + (row.done?.state === "handled" ? "" : notePanel(row, st)); },
};
/** One said to be wrong: is it put right yet? Null while nobody has said. Not yet keeps it for another two weeks. */
const fixPanel = (row, ask, yes) => (row.done?.state === "handled" ? "" : row.work.wrong ? panel(ask, `<div class="td-do"><button type="button" class="ws-btn ws-btn-1" data-td-press='{"do":"right"}'>${yes}</button>${row.done ? "" : `<button type="button" class="ws-btn" data-td-press='{"do":"wrong"}'>Not yet</button>`}</div><p class="td-q">Kept since ${daySaid(row.work.wrong.day)} on ${named(row.work.wrong)}.</p>`) : null);
/** Is a line drawn beside its usual? One that can't be is said in words where the picture would be, and not again under it. */
const drawn = (l) => Boolean((l.what === "price" && l.was) || (l.what === "qty" && l.usual));
/** A line that looks wrong: what is on it beside what is usual for them. */
function linePane(row, st) {
  const l = row.work.line, buy = row.kind === "cost_off", price = l.what === "price" && l.was, qty = l.what === "qty" && l.usual;
  return panel(l.item, (price ? bars([[l.own ? `Last ${l.times} times` : "Others paid", cents(l.was), l.was], [l.no ? `Invoice ${l.no}` : daySaid(l.day), cents(l.each), l.each]]) : qty ? bars([["Usually", num(l.usual), l.usual], [l.no ? `Invoice ${l.no}` : daySaid(l.day), num(l.qty), l.qty]]) : `<p>${esc(row.says ?? "")}</p>`))
    + (fixPanel(row, buy ? "Did they put it right?" : "Is it fixed in your accounting?", "Yes, it's put right") ?? panel("Which is it?", `<div class="td-do"><button type="button" class="ws-btn ws-btn-1" data-td-press='{"do":"wrong"}'>${buy ? (price ? `It should be ${cents(l.was)}` : "It's wrong") : price ? `It should be ${cents(l.was)}, I'll fix it` : "It's wrong, I'll fix it"}</button>${row.answer ? `<button type="button" class="ws-btn" data-join="${esc(row.answer.key)}" data-join-yes="1">${price ? `${cents(l.each)} is right` : esc(row.answer.yes)}</button>` : ""}</div>`)) + (row.work.note && row.done?.state !== "handled" ? notePanel(row, st) : "");
}
/** What needs somebody in a piece of software of theirs (lib/software.js needsToday): why, by when, and the step that moves it on. */
const appWork = (row) => panel(row.why, (row.day ? `<p${row.late && !row.done ? ' class="is-up"' : ""}>${row.past ? `Its day has passed: ${daySaid(row.day)}.` : row.late ? `Due ${daySaid(row.day)}. The work ends after that.` : `${daySaid(row.day)}.`}</p>` : "") + `<div class="td-do">${row.done ? "" : row.acts.map((a, i) => `<button type="button" class="ws-btn${i ? "" : " ws-btn-1"}" data-td-act="${i}">${esc(a.name)}</button>`).join("")}<a class="ws-btn" href="${esc(row.href)}">Open it</a></div>`);
/** A row whose work is done on its own page, or that is only handled or not. */
const plain = (row) => (row.pic ? panel("How long it has been", bars(row.pic)) : "") + (row.done || !row.act ? "" : panel(row.act, `<div class="td-do"><button type="button" class="ws-btn ws-btn-1" data-td-press='{"do":"done"}'>I've handled this</button></div>`));

/** A row of one of their lists: its own figures, and the work its kind of thing asks for (lib/row_work.js). */
const figures = (row) => panel("On this list", `<dl class="td-dl">${row.columns.map((c, i) => (row.cells[i] == null || row.cells[i] === "" ? "" : `<div><dt>${esc(c.label)}</dt><dd>${esc(cellSaid(row.cells[i], c))}</dd></div>`)).join("")}</dl>${row.worked ? `<p class="by-ai-w" data-worked>${esc(row.worked)}</p>` : ""}`);
const listWork = (row) => figures(row) + (row.done ? "" : row.form ? panel(row.form.label, workForm({ ...row.form, on: true }, row.title)) : row.link ? `<div class="td-go"><a class="ow-yes" href="${esc(row.link.href)}">${esc(row.link.label)}</a></div>` : "");

const DONE = (row) => { const d = row.done; return `<div class="td-ok${d.state === "waiting" ? " is-wait" : ""}">${tile(d.state === "waiting" ? "calendar" : "check")}<div><b>${esc(d.said)}</b>${d.until ? `<label>Back here <input type="date" value="${esc(d.until)}" data-td-until></label>` : ""}</div><button type="button" class="ws-btn" data-td-undo>Undo</button></div>`; };
const build = (row) => (row.built ? `<p>You have software watching this: <a href="${esc(buildHref(row.built))}">${esc(row.built)}</a>.</p>` : row.build ? `<div class="td-do"><a class="ws-btn" href="${esc(buildHref(row.build.name))}">Catch the next one for me</a></div>` : "");

export function pane(row, st, o) {
  const body = row.pane === "app" ? appWork(row) : row.pane === "list" ? listWork(row) : row.work?.line ? linePane(row, st) : row.work && Object.hasOwn(PANES, row.pane) ? PANES[row.pane](row, st, o) : plain(row);
  const files = `${row.says && !(row.work?.line && !drawn(row.work.line)) ? `<p>${esc(row.says)}</p>` : ""}${row.touches?.length ? `<ul class="td-from">${row.touches.slice(0, 3).map((t) => `<li><a href="${esc(t.href)}">${kindTile(t.thing, "s")}${esc(t.title)}</a></li>`).join("")}</ul>` : ""}${row.href ? `<p><a href="${esc(`${row.href}&trail=1`)}">Follow it back to your files</a></p>` : ""}`;
  const last = row.pane === "app" ? "" : files + (row.list ? "" : build(row));
  return thingHead({ mark: row.pane === "app" ? tile(row.icon, "l") : row.list && row.pane === "list" ? kindTile(row.icon, "l") : tile(row.icon, "l"), title: row.name, sub: [["list", "app"].includes(row.pane) ? row.sub : `${NAMED[row.kind] ?? row.list}.`, row.worth ? `${usd(row.worth)} ${row.stake}.` : ""].filter(Boolean).join(" "), href: row.href })
    + `<div data-td-pane="${esc(row.id)}">${row.done ? DONE(row) : ""}${body}${last ? panel("From your own files", last) : ""}</div>`;
}
export { listTile };
