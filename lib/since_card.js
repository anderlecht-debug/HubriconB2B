/**
 * "Since your last file" on Today, from lib/since_last.js's view: one row for each thing the file changed, each name
 * opening its own page, and the way to take a wrong file back out. Loaded by the browser with lib/owner_page.js, so it
 * imports nothing.
 *
 * A list of their own is taken out where its files are, so its file has no press here.
 *
 *   sinceCard(since) -> the card's HTML, or "" when no file has joined one before it
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x).toLocaleString("en-US");
const KIND = { invoices: "invoices", bills: "supplier bills", statement: "bank statement" };

const nameItem = (x) => `<li>${x.page ? `<a href="${esc(x.page)}">${esc(x.name)}</a>` : `<b>${esc(x.name)}</b>`} <span>${esc(x.says)}</span></li>`;
const rowItem = (r) => `<li class="sl-row" data-since-row="${esc(r.key)}"><p class="sl-say">${esc(r.say)}</p>${r.names.length ? `<ul class="sl-names">${r.names.map(nameItem).join("")}${r.more ? (r.rest?.length ? `<li><details class="sl-more"><summary>and ${n(r.more)} more</summary><ul class="sl-names">${r.rest.map(nameItem).join("")}${r.more > r.rest.length ? `<li>and ${n(r.more - r.rest.length)} more</li>` : ""}</ul></details></li>` : `<li>and ${n(r.more)} more</li>`) : ""}</ul>` : ""}${r.key === "gone" ? `<button class="ow-save sl-void" type="button" data-file-gone>${r.names.length + r.more === 1 ? "It was voided" : "They were voided"}</button>` : ""}</li>`;

export function sinceCard(s) {
  if (!s?.files?.length) return "";
  const one = s.files.length === 1;
  return `<section class="ws-card sl" data-since aria-labelledby="sl-h"><header class="ws-card-h"><h2 class="ws-label" id="sl-h">Since your last ${one ? "file" : "files"}</h2></header>`
    + (s.rows.length ? `<ul class="sl-l">${s.rows.map(rowItem).join("")}</ul>` : `<p class="sl-none">Nothing changed. Every line in ${one ? "it" : "them"} was here already.</p>`)
    + `<div class="sl-files">${s.files.map((f) => `<p class="ow-note">${esc(f.name)}, ${f.lines == null ? "for" : `${n(f.lines)} ${f.lines === 1 ? "line" : "lines"} of`} ${f.list ? esc(f.list) : KIND[f.kind]}.${f.fixed ? "" : ` <button class="yr-gap-x" type="button" data-file-out="${esc(f.kind)}" data-name="${esc(f.name)}">Wrong file? Take it out</button>`}</p>`).join("")}`
    + `${s.rows.length ? `<p class="ow-note">${esc(s.from)}</p>` : ""}${s.moved && s.files.some((f) => !f.list) ? `<p class="ow-note"><a href="#business?moved=${encodeURIComponent(s.moved)}">See all it changed, from the file to Today</a></p>` : ""}</div></section>`;
}
