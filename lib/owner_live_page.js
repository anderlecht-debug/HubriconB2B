/**
 * Settings' drop folder, drawn (docs/build/LIVE.md): the folder an owner's software leaves its exports in, turned on and
 * off here. Drawn in the browser by assets/owner-live.js from what /api/owner?live=1 says, and only while live
 * connections are switched on: until then the row stays hidden and nothing on any page speaks of it.
 *
 *   livePanel(list, { open, typed, wrong, day }) -> the row's inside. open: the form is showing. typed: what the owner has
 *     typed so far, never the secret. wrong: { field, say }. day(iso) -> a moment in the owner's own words
 *   booksPanel(list, { day }) -> Settings' QuickBooks row      booksFirst(list, { day }) -> the same offer beside the file
 *     box on a new client's first day. Drawn only where QuickBooks can be connected, or already is
 */
import { tile } from "./icons.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** The four boxes, in the order the person who runs the storage has them. */
const BOXES = [
  { key: "address", name: "Address", hint: "Where your storage lives.", eg: "s3.us-east-1.amazonaws.com" },
  { key: "folder", name: "Folder", hint: "The bucket, then the folder inside it.", eg: "acme-exports/daily" },
  { key: "keyId", name: "Key ID", hint: "A key that can list this folder and read its files, and do nothing else.", eg: "" },
  { key: "secret", name: "Key secret", hint: "Kept encrypted, and never shown again, here or to anyone.", eg: "", secret: true },
];

function form(list, { typed = {}, wrong = null }) {
  const boxes = BOXES.map((b) => {
    const bad = wrong?.field === b.key;
    return `<p class="lv-box${bad ? " is-wrong" : ""}"><label for="lv-${b.key}">${b.name}</label><span class="ow-note" id="lv-${b.key}-h">${esc(bad ? wrong.say : b.hint)}</span>`
      + `<input id="lv-${b.key}" name="${b.key}" type="${b.secret ? "password" : "text"}" required autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" data-1p-ignore`
      + `${b.eg ? ` placeholder="${esc(b.eg)}"` : ""}${b.secret ? "" : ` value="${esc(typed[b.key])}"`} aria-describedby="lv-${b.key}-h"${bad ? ` aria-invalid="true"` : ""}></p>`;
  }).join("");
  return `<form class="lv-form" data-live-form><p class="ow-note">For Amazon S3, or any storage that works like it. Whoever looks after your storage has these four.</p>${boxes}`
    + `<div class="ow-row"><button class="ow-yes" type="submit">Open the folder and turn it on</button><button class="ow-save" type="button" data-live-close>Not now</button></div></form>`;
}

/** What one connection is doing, in a sentence: when it was last read, and how much of it was. */
function doing(c, day) {
  if (!c.read_at) return c.said ? "" : "The first read comes within the hour.";
  if (c.kind === "quickbooks") return `Last read ${day(c.read_at)}.`;
  const files = c.files == null ? "" : ` ${c.files === 0 ? "No files read yet." : c.files === 1 ? "One file read so far." : `${c.files.toLocaleString("en-US")} files read so far.`}`;
  return `Last read ${day(c.read_at)}.${files}`;
}

function row(c, day) {
  return `<li class="lv-one" data-live-id="${esc(c.id)}"><p class="lv-name"><b>${esc(c.name)}</b> <span class="ws-state${c.said ? " is-asks" : " is-on"}">${c.said ? "Needs a look" : "On"}</span></p>`
    + `<p class="ow-note">${esc(doing(c, day))}</p>${c.said ? `<p class="lv-said">${esc(c.said)}</p>` : ""}`
    + `<div class="ow-row"><button type="button" class="ow-save" data-live-off="${esc(c.id)}">Turn it off</button></div></li>`;
}

const isBooks = (c) => c.kind === "quickbooks";
/** One filled button at most stands on a page, and here it is never this one: the file's is. */
const connect = (list) => `<button type="button" class="ow-save" data-books-go>${list.some((c) => c.said) ? "Connect QuickBooks again" : list.length ? "Connect another company" : "Connect QuickBooks"}</button>`;
const READS = "I read your invoices, payments, bills, items and purchase orders. I never change anything there, and never look at your bank.";

export function booksPanel(all = [], { day = (iso) => iso } = {}) {
  const list = all.filter(isBooks);
  return `${tile("supplier_bill")}<div class="st-h"><p class="st-k">Your QuickBooks</p>`
    + `<p class="st-v">${list.length ? "I look every hour and read only what changed." : "If you use QuickBooks Online, say yes there once and you stop sending files."} ${READS}</p></div>${connect(list)}`
    + (list.length ? `<ul class="lv-list">${list.map((c) => row(c, day)).join("")}</ul>` : "")
    + `<p class="ow-said" role="status" aria-live="polite" data-books-said></p>`;
}

export function booksFirst(all = [], { day = (iso) => iso } = {}) {
  const list = all.filter(isBooks);
  return (list.length ? `<ul class="lv-list">${list.map((c) => row(c, day)).join("")}</ul>${list.some((c) => c.said) ? connect(list) : ""}`
    : `<p class="ow-note"><b>Use QuickBooks Online?</b> Say yes there once and there is no file to send. ${READS}</p>${connect(list)}`)
    + `<p class="ow-said" role="status" aria-live="polite" data-books-said></p>`;
}

export function livePanel(all = [], { open = false, typed = {}, wrong = null, day = (iso) => iso } = {}) {
  const list = all.filter((c) => !isBooks(c));
  return `<div class="st-h"><p class="st-k">Your drop folder</p>`
    + `<p class="st-v">${list.length ? "I look every hour and read only what is new. I never change or delete anything there." : "If your software can save its reports to a storage folder, I read the new ones every hour and you stop sending files."}</p></div>`
    + (open ? "" : `<button type="button" class="ow-save" data-live-open>${list.length ? "Add a folder" : "Turn on a folder"}</button>`)
    + (list.length ? `<ul class="lv-list">${list.map((c) => row(c, day)).join("")}</ul>` : "")
    + (open ? form(list, { typed, wrong }) : "")
    + `<p class="ow-said" role="status" aria-live="polite" data-live-said>${esc(wrong && !wrong.field ? wrong.say : "")}</p>`;
}
