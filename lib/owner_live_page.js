/**
 * "Connect your business", drawn (docs/build/LIVE.md): every way in but a file, each a row that says what it needs, with
 * what is on under it. QuickBooks is one press, so its row stands first: on a new client's first screen, over the file
 * box, and in Settings. A storage folder and a database wait behind one line, "Other ways to connect", and only where they
 * are offered (lib/owner_live.js othersOn) or one is on. Drawn in the browser by assets/owner-live.js from what /api/owner?live=1 says, and only while live
 * connections are switched on: until then the rows stay hidden and nothing on any page speaks of them.
 *
 *   booksSlot({ first }) -> QuickBooks' row, hidden and empty for the page to hold. first: drawn at once, with the page's filled button
 *   otherWays() -> the storage folder's and the database's, behind their one line, hidden until there is something in them
 *   booksPanel(list, { day }) -> QuickBooks' row. Drawn only where it can be connected, or already is
 *   livePanel(list, { open, typed, wrong, day }) -> the storage folder's. open: the form is showing. typed: what the owner
 *     has typed so far, never the secret. wrong: { field, say }. day(iso) -> a moment in the owner's own words
 *   databasePanel(list, { open, typed, wrong, found, day }) -> the database's. found: { tables, note }, what a look in it
 *     found, for the owner to say which to read
 *   splitLine(text) -> { address, name, user, password } out of a whole postgresql:// line, or null when it isn't one
 */
import { tile } from "./icons.js";
import { numberPress } from "./number_words.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** The four boxes, in the order the person who runs the storage has them. */
const BOXES = [
  { key: "address", name: "Address", hint: "Where your storage lives.", eg: "s3.us-east-1.amazonaws.com" },
  { key: "folder", name: "Folder", hint: "The bucket, then the folder inside it.", eg: "acme-exports/daily" },
  { key: "keyId", name: "Key ID", hint: "A key that can list this folder and read its files, and do nothing else.", eg: "" },
  { key: "secret", name: "Key secret", hint: "Kept encrypted, and never shown again, here or to anyone.", eg: "", secret: true },
];

/** What opens a database. The certificate is asked for only where the database turns out to use one of its own. */
const DB_BOXES = [
  { key: "address", name: "Address", hint: "Or paste the whole line that starts with postgresql, and I fill in the rest.", eg: "db.example.com" },
  { key: "name", name: "Database", hint: "Its name.", eg: "" },
  { key: "user", name: "Login", hint: "One that can read and nothing else. I turn away one that can change anything.", eg: "" },
  { key: "password", name: "Password", hint: "Kept encrypted, and never shown again, here or to anyone.", eg: "", secret: true },
  { key: "ca", name: "Certificate", hint: "", eg: "", long: true },
];

export function splitLine(text) {
  let u;
  if (!/^postgres(ql)?:\/\//i.test(String(text ?? "").trim())) return null;
  try {
    u = new URL(String(text).trim().replace(/^[a-z]+:/i, "http:"));   // a browser takes only the kinds of address it knows apart
    const of = (v) => decodeURIComponent(v);
    return u.hostname ? { address: u.hostname + (u.port && u.port !== "5432" ? `:${u.port}` : ""), name: of(u.pathname.slice(1)), user: of(u.username), password: of(u.password) } : null;
  } catch { return null; }
}

function boxesOf(list, id, { typed = {}, wrong = null }) {
  return list.map((b) => {
    const bad = wrong?.field === b.key, at = `${id}-${b.key}`, same = `id="${at}" name="${b.key}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" data-1p-ignore aria-describedby="${at}-h"${bad ? ` aria-invalid="true"` : ""}`;
    return `<p class="lv-box${bad ? " is-wrong" : ""}"><label for="${at}">${b.name}</label><span class="ow-note" id="${at}-h">${esc(bad ? wrong.say : b.hint)}</span>`
      + (b.long ? `<textarea ${same} rows="4">${esc(typed[b.key])}</textarea>`
        : `<input ${same} type="${b.secret ? "password" : "text"}" required${b.eg ? ` placeholder="${esc(b.eg)}"` : ""}${b.secret ? "" : ` value="${esc(typed[b.key])}"`}>`) + `</p>`;
  }).join("");
}

function form(how) {
  return `<form class="lv-form" data-live-form><p class="ow-note">For Amazon S3, or any storage that works like it. Whoever looks after your storage has these four.</p>${boxesOf(BOXES, "lv", how)}`
    + `<div class="ow-row"><button class="ow-yes" type="submit">Open the folder and turn it on</button><button class="ow-save" type="button" data-live-close>Not now</button></div></form>`;
}

/** What one connection is doing, in a sentence: when it was last read, and how much of it was. */
function doing(c, day) {
  if (!c.read_at) return c.said ? "" : "The first read comes within the hour.";
  if (c.kind !== "folder") return `Last read ${day(c.read_at)}.`;
  const files = c.files == null ? "" : ` ${c.files === 0 ? "No files read yet." : c.files === 1 ? "One file read so far." : `${c.files.toLocaleString("en-US")} files read so far.`}`;
  return `Last read ${day(c.read_at)}.${files}`;
}

function row(c, day) {
  return `<li class="lv-one" data-live-id="${esc(c.id)}"><p class="lv-name"><b>${esc(c.name)}</b> <span class="ws-state${c.said ? " is-asks" : " is-on"}">${c.said ? "Needs a look" : "On"}</span></p>`
    + `<p class="ow-note">${esc(doing(c, day))}</p>${c.said ? `<p class="lv-said">${esc(c.said)}</p>` : ""}${(c.numbers ?? []).map((q) => `<div class="lv-asks">${numberPress({ ...q, is: true })} ${numberPress({ ...q, is: false })}</div>`).join("")}`
    + (c.pairs ?? []).map((p) => `<div class="lv-asks"><p class="lv-pair">${esc(p.say)}</p>${[["yes", "The newer replaces the older"], ["no", "They are two"]].map(([v, t]) => `<button type="button" class="ow-save" data-pair-is="${v}" data-kind="${esc(p.kind)}" data-key="${esc(p.key)}">${t}</button>`).join(" ")}</div>`).join("")
    + `<div class="ow-row"><button type="button" class="ow-save" data-live-off="${esc(c.id)}">Turn it off</button></div></li>`;
}

const listOf = (list, day) => (list.length ? `<ul class="lv-list">${list.map((c) => row(c, day)).join("")}</ul>` : "");
const of = (all, kind) => all.filter((c) => c.kind === kind);
const head = (icon, name, says) => `${tile(icon)}<div class="st-h"><p class="st-k">${name}</p><p class="st-v">${says}</p></div>`;
const spoken = (key, say = "") => `<p class="ow-said" role="status" aria-live="polite" data-${key}-said>${esc(say)}</p>`;

const slot = (k) => `<li class="st-row" data-st="${k}" data-${k}-row hidden></li>`;
export const booksSlot = ({ first = false } = {}) => (first ? `<li class="st-row" data-st="books" data-books-row data-main>${booksPanel([], { main: true })}</li>` : slot("books"));
export const otherWays = () => `<details class="lv-others" data-ways-others hidden><summary>Other ways to connect</summary><ul class="st-rows">${slot("live")}${slot("db")}</ul></details>`;

/** One filled button at most stands on a page: on a new client's first screen it is this one. */
const connect = (list, main) => `<button type="button" class="${main ? "ow-yes" : "ow-save"}" data-books-go>${list.some((c) => c.said) ? "Connect QuickBooks again" : list.length ? "Connect another company" : "Connect QuickBooks"}</button>`;
const READS = "I read your invoices, payments, bills, items and purchase orders. I never change anything there, and never look at your bank.";

export function booksPanel(all = [], { day = (iso) => iso, main = false } = {}) {
  const list = of(all, "quickbooks");
  return head("supplier_bill", "QuickBooks Online", `${list.length ? "I look every hour and read only what changed." : "Needs only your yes at QuickBooks."} ${READS}`)
    + connect(list, main) + listOf(list, day) + spoken("books");
}

export function livePanel(all = [], { open = false, typed = {}, wrong = null, day = (iso) => iso } = {}) {
  const list = of(all, "folder");
  return head("storage", "Amazon S3 storage", list.length ? "I look every hour and read only what is new. I never change or delete anything there."
    : "For software that can save its reports to a storage folder. Needs the folder's address and a key that can only read. I read the new ones every hour.")
    + (open ? "" : `<button type="button" class="ow-save" data-live-open>${list.length ? "Connect another folder" : "Connect storage"}</button>`)
    + listOf(list, day) + (open ? form({ typed, wrong }) : "") + spoken("live", wrong && !wrong.field ? wrong.say : "");
}

const rowsSaid = (n) => `${n.toLocaleString("en-US")} ${n === 1 ? "row" : "rows"}`;
/** What was found, in the owner's words first and the database's own second, each with a name out of it to know it by. */
function tablesForm({ tables, note }) {
  const kinds = new Map();
  for (const t of tables) kinds.set(t.kind, (kinds.get(t.kind) ?? 0) + 1);
  const twice = [...kinds].filter(([, k]) => k > 1).map(([k]) => k.toLowerCase());
  return `<form class="lv-form" data-db-tables><fieldset class="lv-tables"><legend>Which of these shall I read?</legend>`
    + tables.map((t) => `<label class="lv-table"><input type="checkbox" name="table" value="${esc(t.table)}"${t.yes ? " checked" : ""}><span><b>${esc(t.kind)}</b>`
      + `<span class="ow-note">${esc(`${t.table}, ${rowsSaid(t.n)}${t.like.length ? `, such as ${t.like.join(" and ")}` : ""}`)}</span></span></label>`).join("") + `</fieldset>`
    + (twice.length ? `<p class="ow-note">More than one holds ${esc(twice.join(" and "))}. Tick a second one only if nothing in it is in the first, or it is counted twice.</p>` : "")
    + (note ? `<p class="ow-note">${esc(note)}</p>` : "")
    + `<div class="ow-row"><button class="ow-yes" type="submit">Read these every hour</button><button class="ow-save" type="button" data-db-close>Not now</button></div></form>`;
}

export function databasePanel(all = [], { open = false, typed = {}, wrong = null, found = null, day = (iso) => iso } = {}) {
  const list = of(all, "database"), boxes = DB_BOXES.filter((b) => b.key !== "ca" || wrong?.field === "ca" || typed.ca);
  return head("database", "Postgres database", list.length ? "I look every hour and read only what changed. I can't change anything there."
    : "Needs its address and a login that can only read. I find the tables myself, and you say which ones I read.")
    + (open || found ? "" : `<button type="button" class="ow-save" data-db-open>${list.length ? "Connect another, or change the tables" : "Connect a database"}</button>`)
    + listOf(list, day)
    + (found ? tablesForm(found) : open ? `<form class="lv-form" data-db-form><p class="ow-note">Whoever looks after your database has these. Nothing is kept until you say which tables.</p>${boxesOf(boxes, "db", { typed, wrong })}`
      + `<div class="ow-row"><button class="ow-yes" type="submit">Open it and look</button><button class="ow-save" type="button" data-db-close>Not now</button></div></form>` : "")
    + spoken("db", wrong && !wrong.field ? wrong.say : "");
}
