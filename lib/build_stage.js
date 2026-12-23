/**
 * Build, drawn (docs/build/BUILD.md): one place where the owner says what they still do by hand and works on what comes of it. On the left, in
 * the frame's first part (lib/three_part.js), what they said, the pieces it is made of and the box to say more; the rest is the
 * software itself, working, with how it is built one press away.
 *
 *   stageScreen(s)            one piece of software: s is what lib/build_screen.js puts together
 *   askScreen(s)              Build before anything is said: the box, and what they have built beside it (lib/owner_page.js),
 *                             or with one thing already in it ("Build something for this")
 *   checkScreen(g)            what was made of their words, held up beside them, before any of it opens (lib/owner_gaps.js `check`)
 *   cellSaid(v, column)       a figure as it is read: money, days, a percent, a day
 *   priceSaid(v, { cost, sell })   what a price being typed runs into, or ""
 *   workForm(w, who)          the boxes under a row for the work on it
 *   passes(value, op, line)   whether a row is past a line: the server's and the page's one comparison
 *
 * Pure: strings in, a string out. The browser loads it, so it imports only the frame, the icons and the drawing.
 */
import { traced, wiring } from "./build_page.js";
import { WHOLE, checkParts, tookSaid, nearOnes, needAction, waitingOn, wholeDoor } from "./built_page.js";
import { glyph, kindTile, listTile, systemTile } from "./icons.js";
import { threePart } from "./three_part.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n$ = (n) => Number(n).toLocaleString("en-US");
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const passes = (v, op, line) => (v == null ? false : op === ">" ? v > line : op === ">=" ? v >= line : op === "<" ? v < line : v <= line);

/** A price of one thing carries its cents, and a part of a cent where it has one; any other money is whole dollars. */
const EACH = /(^|_)(unit|price|cost|each|paid|made|usual)(_|$)/;
export function cellSaid(v, c, asOf = "") {
  if (v == null || v === "") return "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (c.type === "date") return /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${MONTH[+v.slice(5, 7) - 1]} ${+v.slice(8, 10)}${asOf && v.slice(0, 4) !== asOf.slice(0, 4) ? `, ${v.slice(0, 4)}` : ""}` : String(v);
  if (typeof v !== "number") return String(v);
  // a count that more went out of than it had: none are left, whatever the sum says
  if (v < 0 && /^(?:on_hand|on_hand_now|days_left)$/.test(c.by)) return "None";
  if (c.unit === "$") return `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", EACH.test(c.by) || Math.abs(v) < 10 ? { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(v * 100 - Math.round(v * 100)) > 1e-6 ? 4 : 2 } : { maximumFractionDigits: 0 })}`;
  const n = (Math.abs(v) >= 10 && c.unit !== "%" ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString("en-US");
  return c.unit === "%" ? `${n}%` : c.unit === "days" ? `${n} ${Number(n) === 1 ? "day" : "days"}` : n;
}
/** A slider's line in words: "5%", "14 days", "$500". */
export const lineSaid = (v, unit) => (unit === "$" ? `$${n$(v)}` : unit === "%" ? `${v}%` : unit === "days" ? `${n$(v)} ${Number(v) === 1 ? "day" : "days"}` : n$(v));

// ── the left: what they said, what it is made of, and the box ──
export const headLeft = `<header class="tp-h hb-lh"><span class="hb-mark">${systemTile("hubris")}</span><h1>Hubris builds your software</h1></header>`;
export const piece = (p) => `<li${p.state === "open" ? ' class="is-open"' : ""}>${p.icon}<span class="hb-pn">${esc(p.name)}</span>${p.act ? p.act : `<b${p.live ? " data-bs-live" : ""}>${esc(p.says)}</b>`}</li>`;
const sayBox = ({ label, button, attr, placeholder = "", words = "", note = "" }) => `<form class="hb-say" ${attr}><label class="sr-only" for="bs-words">${esc(label)}</label><textarea id="bs-words" name="words" rows="3" maxlength="300" placeholder="${esc(placeholder)}" ${/gap/.test(attr) ? "data-gap-words" : "data-bs-words"}>${esc(words)}</textarea>`
  + `<div class="hb-say-f"><p role="status" aria-live="polite" ${/gap/.test(attr) ? "data-gap-said" : "data-bs-said"}>${esc(note)}</p><button class="ow-yes" type="submit">${esc(button)}</button></div></form>`;

const act = (a) => a.html ?? (a.href ? `<a class="ws-btn" href="${esc(a.href)}">${esc(a.label)}</a>` : `<button class="ws-btn" type="button" ${a.attr}>${esc(a.label)}</button>`);
function more(a) {
  if (!a?.length) return "";
  return `<details class="bw-more hb-more"><summary class="ws-btn">More</summary><div class="bw-more-b">${a.map(act).join("")}</div></details>`;
}

// ── the software, working ──
const TAG = { ready: ["Trying it on your numbers", "try"], draft: ["Waiting for your yes", "try"], waits: ["Waiting on a file", "try"], stuck: ["Can't be worked out today", "no"], plan: ["Not built yet", "try"] };
function control(k) {
  if (k.kind === "off") return `<button class="hb-off" type="button" data-knob="${esc(k.id)}" data-v="false" aria-label="Take off: ${esc(k.label)}">${esc(k.label)}<span aria-hidden="true">×</span></button>`;
  if (k.kind === "slide") {
    const at = k.stops ? k.stops.indexOf(k.value) : k.value, on = k.on ? ` data-op="${esc(k.on.op)}"${k.flip ? " data-flip" : ""}` : "";
    return `<div class="hb-k is-slide"><label for="k-${esc(k.id)}">${esc(k.label)} <output for="k-${esc(k.id)}">${esc(lineSaid(k.value, k.unit))}</output></label><input type="range" id="k-${esc(k.id)}" data-knob="${esc(k.id)}" data-unit="${esc(k.unit ?? "")}"${on}${k.stops ? ` data-stops="${k.stops.join(",")}"` : ""} min="${k.stops ? 0 : k.min}" max="${k.stops ? k.stops.length - 1 : k.max}" step="${k.stops ? 1 : k.step}" value="${at}" aria-valuetext="${esc(lineSaid(k.value, k.unit))}"></div>`;
  }
  const wide = k.options.length > 4 || k.options.reduce((n, o) => n + o.name.length, 0) > 44;
  if (wide) return `<div class="hb-k"><label for="k-${esc(k.id)}">${esc(k.label)}</label><select id="k-${esc(k.id)}" data-knob="${esc(k.id)}">${k.options.map((o) => `<option value="${esc(o.v)}"${o.v === k.value ? " selected" : ""}>${esc(o.name)}</option>`).join("")}</select></div>`;
  return `<fieldset class="hb-k"><legend>${esc(k.label)}</legend><div class="hb-seg">${k.options.map((o) => `<label><input type="radio" name="k-${esc(k.id)}" data-knob="${esc(k.id)}" value="${esc(o.v)}"${o.v === k.value ? " checked" : ""}><span>${esc(o.name)}</span></label>`).join("")}</div></fieldset>`;
}

function table(s) {
  const t = s.table, warn = t.columns.find((c) => c.bar), at = t.columns.indexOf(warn), most = Math.max(1e-9, ...t.rows.map((r) => Math.abs(r.cells[at] ?? 0)).filter(Number.isFinite));
  const cell = (r, c, i) => {
    const v = r.cells[i], said = esc(cellSaid(v, c, s.asOf));
    if (c.type === "words") return `<td class="is-words" data-l="${esc(c.label)}">${said}</td>`;
    if (c !== warn || typeof v !== "number") return `<td class="is-n" data-l="${esc(c.label)}">${said}</td>`;
    return `<td class="is-bar" data-l="${esc(c.label)}"><span class="hb-bw"><span class="hb-bar is-${c.bar}" style="--w:${Math.max(2, Math.round((Math.abs(v) / most) * 100))}%" aria-hidden="true"></span>${said}</span></td>`;
  };
  const row = (r, i) => `<tr data-row="${i}"${r.in ? "" : " hidden"}${r.done ? ' class="is-done"' : ""}${r.on ? ` data-kind="${esc(r.on.kind)}" data-key="${esc(r.on.key ?? "")}"` : ""} data-k="${esc(JSON.stringify(r.k))}">`
    + `<th scope="row"><span class="hb-who">${kindTile(r.kind)}<span>${r.href ? `<a class="ow-named" href="${esc(r.href)}">${esc(r.who)}</a>` : esc(r.who)}${r.sub ? `<small>${esc(r.sub)}</small>` : ""}${r.did ? `<b class="hb-did">${esc(r.did)}</b>` : ""}</span></span></th>${t.columns.map((c, j) => cell(r, c, j)).join("")}<td class="hb-act">${r.act ?? ""}</td></tr>`;
  const shown = t.rows.filter((r) => r.in).length;
  return `<div class="hb-scroll"><table class="hb-tb" data-bs-table data-whole="${t.whole ? 1 : 0}"><thead><tr><th scope="col">${esc(s.one)}</th>${t.columns.map((c) => `<th scope="col"${c.type === "words" || c.bar ? "" : ' class="is-n"'}>${esc(c.label)}</th>`).join("")}<th scope="col"><span class="sr-only">What you can do</span></th></tr></thead><tbody>${t.rows.map(row).join("")}</tbody></table></div>`
    + `<p class="hb-none" data-bs-none${shown ? " hidden" : ""}>Nothing on it at this setting today.</p>${t.total > t.rows.length ? `<p class="hb-left"><a href="${esc(s.toolHref)}">See all ${n$(t.total)}</a></p>` : ""}`;
}

function software(s) {
  const [tag, tone] = s.off && s.state === "ready" ? ["Off", "try"] : s.state === "waits" && waitingOn(s.needs) ? [`Waiting on ${waitingOn(s.needs).on}`, "try"] : s.state === "on" ? (s.tried ? ["Trying a change", "try"] : [s.when, "on"]) : TAG[s.state];
  // on a phone the first control stands alone, and the rest are a press away, so the first row is in sight under it
  const controls = s.knobs.length ? `<div class="hb-ks" data-bs-knobs>${s.knobs.map(control).join("")}${s.knobs.length > 1 ? `<button type="button" class="ws-btn hb-fold" data-bs-fold aria-expanded="false">More</button>` : ""}</div>` : "";
  const body = s.plan ? "" : s.note && !s.table?.rows.length ? `<div class="hb-wait"><p>${esc(s.note)}</p>${s.needs ? needAction(s.needs) : ""}</div>` : (s.note ? `<p class="hb-note">${esc(s.note)}</p>` : "") + controls + table(s);
  return `<section class="hb-app" data-build="${esc(s.name)}" data-build-state="${esc(s.state)}"><header class="hb-app-h">${listTile(s.title ?? s.name)}<h2>${esc(s.title ?? s.name)}</h2><span class="hb-tag is-${tone}">${esc(tag)}</span></header>${body}</section>`;
}

/** What a price being typed runs into, in a few words: under what it costs, or a long way from what they charge now. "" when neither. */
export function priceSaid(v, { cost = null, sell = null } = {}) {
  const n = Number(String(v).replace(/[$,\s]/g, "")), $ = (x) => `$${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (!(n > 0)) return "";
  if (cost && n < cost) return `That's below the ${$(cost)} it costs you.`;
  const off = sell ? Math.round((n / sell - 1) * 100) : 0;
  return Math.abs(off) >= FAR ? `That's ${Math.abs(off)}% ${off > 0 ? "more" : "less"} than the ${$(sell)} you charge now.` : "";
}
const FAR = 15;

/** What else they asked for in the same breath, and the way back when it isn't what they meant. */
export function took(t, { parts = true, door = true } = {}) {
  if (!t) return "";
  const left = (t.took?.length ? `<p class="hb-line hb-took">${esc(tookSaid(t.took))}</p>` : "") + (t.left ?? []).map((x) => `<p class="hb-line hb-missed">It leaves out “${esc(x)}”.${parts ? ` <button type="button" class="hb-link" data-bs-part="${esc(x)}">Try it</button>` : ""}</p>`).join("") + (t.left?.length && door ? `<div class="hb-whole"><p class="hb-line">${WHOLE}</p>${wholeDoor}</div>` : "");
  const also = t.also?.length ? `<ul class="hb-also" aria-label="You asked for this too">${t.also.map((x) => `<li><span>You asked for this too: <b>${esc(x.name)}</b><small>${esc(x.says)}</small>${x.took?.length ? `<small>${esc(tookSaid(x.took))}</small>` : ""}${x.left?.length ? `<small>It leaves out ${esc(x.left.map((y) => `“${y}”`).join(", "))}.</small>` : ""}</span>${x.href ? `<a class="ws-btn" href="${esc(x.href)}">Look at it</a>` : x.say ? `<button type="button" class="ws-btn" data-gap-try="${esc(x.say)}">Say it on its own</button>` : ""}</li>`).join("")}</ul>` : "";
  return left + also + (t.id ? `<details class="hb-not"><summary>Not what I meant</summary>${nearOnes(t.near, t.id)}<button type="button" class="hb-link" data-gap-again="${esc(t.id)}" data-words="${esc(t.words)}">Say it another way</button></details>` : "");
}

/** The boxes one row's work takes, under the row (lib/row_work.js). w.on: whether the list is on, so what is typed can be kept. */
export function workForm(w, who = "") {
  const field = (f) => `<label><span>${esc(f.label)}</span>${f.type === "pick" ? `<select name="${esc(f.name)}">${f.options.map(([v, n]) => `<option value="${esc(v)}"${v === f.value ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>` : f.type === "money" ? `<span class="hb-money">$<input name="${esc(f.name)}" inputmode="decimal" autocomplete="off" value="${esc(f.value)}" required></span>` : `<input name="${esc(f.name)}" type="${f.type}" value="${esc(f.value)}" maxlength="200" autocomplete="off"${f.may ? "" : " required"}>`}</label>`;
  return `<form class="hb-wf" data-bs-row aria-label="${esc(`${w.label}, ${who}`)}">${w.fields.map(field).join("")}<button class="ow-yes" type="submit">${w.on ? "Keep it" : "Try it"}</button><button class="ws-btn" type="button" data-bs-shut>Cancel</button><p class="hb-warn" role="status" aria-live="polite" data-bs-price hidden></p><p role="status" aria-live="polite" data-bs-row-said>${esc(w.on ? w.hint : `${w.hint} Nothing is kept until you turn it on.`.trim())}</p></form>`;
}

/** The rows under the box that is picked on the drawing, from the owner's own files. */
export function boxRows(b, href) {
  if (!b) return "";
  // the piece itself: its rows, and the one picked followed back to the lines it stands on
  if (b.follow) return `<section class="hb-app hb-box" data-bs-box><header class="hb-app-h">${listTile(b.name)}<h2>${esc(b.name)}</h2><span class="hb-from">${n$(b.total)} now</span></header>${b.rows.length ? `<ul class="hb-fol">${b.rows.map((r) => `<li${r.here ? ' class="is-here"' : ""}><div><b>${esc(r.who)}</b><p>${esc(r.says)}</p></div>${r.href ? `<a class="ws-btn" data-bs-go href="${esc(r.href)}">Follow it back</a>` : ""}</li>`).join("")}</ul>` : `<p class="hb-none">Nothing on it today.</p>`}</section>${b.trace ? traced(b.trace, href) : ""}`;
  const rows = b.rows.map((r) => `<tr${r.here ? ' class="is-here"' : ""}>${r.cells.map((v, i) => `<td${b.columns[i].type === "number" ? ' class="is-n"' : ""} data-l="${esc(b.columns[i].label)}">${esc(cellSaid(v, b.columns[i], b.asOf))}</td>`).join("")}${b.lined ? `<td class="is-src" data-l="Where">${esc(r.at)}</td>` : ""}</tr>`).join("");
  return `<section class="hb-app hb-box" data-bs-box><header class="hb-app-h">${b.icon}<h2>${esc(b.name)}</h2><span class="hb-from">${esc(b.from)}</span></header>${b.rows.length ? `<div class="hb-scroll"><table class="hb-tb"><thead><tr>${b.columns.map((c) => `<th scope="col"${c.type === "number" ? ' class="is-n"' : ""}>${esc(c.label)}</th>`).join("")}${b.lined ? `<th scope="col">Where</th>` : ""}</tr></thead><tbody>${rows}</tbody></table></div>${b.total > b.rows.length ? `<p class="hb-left">${n$(b.rows.length)} of ${n$(b.total)}${b.href ? ` · <a href="${esc(b.href)}">See all of them</a>` : ""}</p>` : ""}` : `<p class="hb-none">${esc(b.empty ?? "Nothing here yet.")}</p>`}</section>`;
}

/** Beside every "Turn it on": the promise that lets them press it. We send nothing and change nothing in their accounting (docs/build/BUILD.md). */
export const SAFE = `<p class="hb-safe">Turning it on sends nothing.</p>`;
const turnsOn = (buttons) => buttons.some((b) => /class="hb-on"/.test(b.html ?? ""));
const tabs = (list, right = "") => `<div class="tp-h hb-tabs"><div role="tablist" aria-label="Two ways to see it">${list.map((t) => `<button type="button" role="tab" id="bs-t-${t.key}" aria-controls="bs-p-${t.key}" aria-selected="${t.on ? "true" : "false"}" tabindex="${t.on ? 0 : -1}" data-bs-tab="${t.key}">${esc(t.name)}</button>`).join("")}</div><div class="hb-do">${right}</div></div>`;
const pane = (key, on, body) => `<div class="hb-pane" id="bs-p-${key}" role="tabpanel" aria-labelledby="bs-t-${key}"${on ? "" : " hidden"}>${body}</div>`;
const page = (left, middle, attr = "") => `<section class="hb" data-room-body="business" data-bs ${attr}>${threePart({ name: "build", left, middle })}</section>`;

/**
 * s: { at, name, state, tried, as, asOf, when, one, asked: { by, words }, heard, pieces, knobs, table, note, needs, w, box, tab, asks, before,
 *      buttons, more, say, toolHref, href, extra }
 */
export function stageScreen(s) {
  const left = `${headLeft}<div class="hb-l"><div class="hb-top">${s.asked ? `<p class="hb-said"><span class="sr-only">${esc(s.asked.by)}: </span>${esc(s.asked.words)}</p>${/^Your AI/.test(s.asked.by) ? `<p class="hb-by">${glyph("words")}${esc(s.asked.by)}</p>` : ""}` : ""}<p class="hb-line" data-bs-line>${esc(s.line)}</p>${took(s.took)}</div>`
    + `<div class="hb-rest"><ul class="hb-ps">${s.pieces.map(piece).join("")}</ul>`
    + `<div class="hb-talk" data-bs-talk aria-live="polite">${(s.asks ?? []).map((a) => `<p class="hb-said">${esc(a.words)}</p><p class="hb-line">${esc(a.why ?? "I can't make that change here yet.")} Kept as you asked it. <button type="button" class="hb-link" data-bs-unask="${esc(a.id)}">Take it out</button></p>`).join("")}</div>`
    + (s.clash ? `<div class="hb-before" data-bs-clash><p><b>Its name is out of date</b>It says “${esc(s.clash.from)}”, which is what it showed before.</p><button class="ws-btn" type="button" data-bs-rename="${esc(s.at)}">Call it “${esc(s.clash.to)}”</button></div>` : "")
    + (s.before ? `<div class="hb-before"><p><b>The version before</b>${esc(s.before.says)}</p><button class="ws-btn" type="button" data-own-back="${esc(s.name)}">Put it back</button></div>` : "")
    + `${more(s.more)}</div></div>`
    + (s.plan ? sayBox({ label: "Say it another way", button: "Build it", attr: `data-gap-form data-instead="${esc(s.gap)}"`, placeholder: "Say it another way" }) : sayBox({ label: "Say what to change", button: "Change it", attr: "data-bs-form", placeholder: "Say what to change" }));
  const list = [...(s.plan ? [] : [{ key: "app", name: "Your software", on: s.tab !== "map" }]), { key: "map", name: "How it's built", on: s.plan || s.tab === "map" }];
  return page(left, tabs(list, (turnsOn(s.buttons) ? SAFE : "") + s.buttons.map(act).join("")) + `<p class="ow-said hb-told" role="status" aria-live="polite" data-yours-said></p>`
    + (s.plan ? "" : pane("app", s.tab !== "map", software(s) + (s.extra ?? "")))
    + pane("map", s.plan || s.tab === "map", `<div class="hb-map">${wiring(s.w, { href: s.href })}</div>${boxRows(s.box, s.href)}${s.under ?? ""}`),
  `data-at="${esc(s.at)}" data-as="${esc(s.as ?? "")}"`);
}

/** g: the gap with its check. also: what else the same sentence asked for (lib/took.js). Their words stay on the left, and in the box to say it another way. */
export function checkScreen(g, { also = [], door = true } = {}) {
  const left = `${headLeft}<div class="hb-l"><div class="hb-top"><p class="hb-said">${esc(g.words)}</p><p class="hb-line">Nothing is open or on yet. Check what I'd open against what you said.</p>${took({ also }, { parts: false })}</div></div>`;
  const near = g.near?.length ? `<section class="ck-more"><h3 class="ck-h">Or perhaps ${g.near.length > 1 ? "one of these" : "this"}</h3><div class="yr-near">${nearOnes(g.near, g.id)}</div></section>` : "";
  return page(left + (g.id ? sayBox({ label: "Say it another way", button: "Build it", attr: `data-gap-form data-instead="${esc(g.id)}"`, placeholder: "Say it another way" }) : ""),
    `<div class="tp-h hb-tabs"><h2 class="ck-t">Is this what you meant?</h2></div><p class="ow-said hb-told" role="status" aria-live="polite" data-yours-said></p><div class="hb-pane"><section class="hb-app ck-app">${checkParts(g.check, { guess: g.guess, door })}</section>${near}</div>`, "data-check-screen");
}

/** Before anything is said. thing: { kind, key, title } they came from, with sentences about it. last: the question about the last thing they said. */
export function askScreen({ open = true, tries = [], last = "", thing = null, middle, tab = "app", map = "", room = "built" }) {
  const left = `${headLeft}<div class="hb-l"><div class="hb-top"><h2 class="hb-q">What do you still do by hand?</h2>${thing ? `<p class="hb-thing">${kindTile(thing.kind)}<b>${esc(thing.title)}</b></p>` : `<p class="hb-line">Say it the way you'd tell a new hire.</p>`}${last}</div>`
    + (tries.length ? `<ul class="hb-tries hb-rest">${tries.map((t) => `<li><button type="button" data-gap-try="${esc(t)}">${esc(t)}</button></li>`).join("")}</ul>` : "") + `</div>`
    + (!open ? "" : sayBox({ label: "What do you still do by hand?", button: "Build it", attr: `data-gap-form${thing ? ` data-about="${esc(JSON.stringify([thing.kind, thing.key]))}"` : ""}`, placeholder: thing ? `Say what to build for ${thing.title}` : "Say it here" }));
  return `<section class="hb is-ask" data-room-body="${esc(room)}" data-bs>${threePart({ name: "build", left, middle: tabs([{ key: "app", name: "Your software", on: tab !== "map" }, ...(map ? [{ key: "map", name: "How it all connects", on: tab === "map" }] : [])]) + `<p class="ow-said hb-told" role="status" aria-live="polite" data-yours-said></p>` + pane("app", tab !== "map", middle) + (map ? pane("map", tab === "map", map) : "") })}</section>`;
}
