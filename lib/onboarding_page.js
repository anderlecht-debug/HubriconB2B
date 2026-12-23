/**
 * Onboarding, drawn (lib/onboarding.js pathOf): the steps along the top, and the one the owner is on. Shared by the
 * setup screen and by Built (lib/owner_page.js), so a list ready to keep and the box a gap is said in are the same
 * thing in both places.
 *
 *   pathStrip(path)               the steps, each done, here or next, said in words
 *   stageCard(path, { sitting })  the step they are on, with its one filled button
 *   HEAD[stage](view)             the step's headline and its one sentence
 *   unseenCard, readFold          what their books don't say (lib/unseen.js), each with Build; and what was read, one line
 *   listShows, keepCard, sayForm  a list's rows, a list with Turn it on, and the box a gap is said in
 *   needSaid, openAt, opens       what a list needs first, and the way to its whole screen (lib/owner_tool.js)
 *
 * A setup sitting (lib/sitting.js) may send files and look; saying a gap, a join and Keep wait for the owner's own
 * sign-in, so there each of those is one button that opens it. Someone the owner added (staff, lib/access.js) works the
 * same path; opening Today stays the owner's, so it is said, not drawn as a button. Pure:
 * strings in, a string out.
 */
import { cantSaid, checkParts, needAction, tookSaid } from "./built_page.js";
import { drawPic } from "./unseen_pic.js";

import { kindTile, listTile, tile } from "./icons.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const n = (x) => Number(x ?? 0).toLocaleString("en-US");

/** What a list needs before it can show anything, and where it comes from: a file to send, or something kept in the app. */
export const needSaid = (needs) => /\.$/.test(needs) ? needs : `It needs ${needs} first.${/\b(?:log|mark|keep|enter|add)\w*\b/i.test(needs) ? "" : " Send one like any file."}`;

/** A list's name as the way to its whole screen (lib/owner_tool.js). */
export const openAt = (name) => esc(`#business?${new URLSearchParams({ tool: name })}`);
export const opens = (name) => `<a href="${openAt(name)}">${esc(name)}</a>`;

/** What an empty list says: of customers, or of a kind of thing only this business has ("machines"). */
export const noneSaid = (things) => (things ? `None of your ${things} today. The list fills the day one belongs on it.` : "Nobody on your latest files. It shows names the day somebody is.");
/** The same of items, invoices and prices, which are nobody. */
const nothingSaid = (w) => (!w.things && w.noun && !["account", "customer", "supplier"].includes(w.noun) ? `No ${w.noun} belongs on it today. It fills the day one does.` : noneSaid(w.things));
/** A name on a list, opening its own page on the map where it has one (lib/own_pages.js). */
export const named = (r) => (r.page ? `<a class="ow-named" href="${esc(r.page)}"><b>${esc(r.who)}</b></a>` : `<b>${esc(r.who)}</b>`);
/** What a list shows on the owner's latest files: the first three names, or what it needs first, or nothing. */
export function listShows(w, tag) {
  // a sentence that opens on the name carries on from it, so the name is said once
  const line = (r) => (String(r.says).startsWith(`${r.who} `) ? `${named(r)}${esc(String(r.says).slice(String(r.who).length))}` : `${named(r)}: ${esc(r.says)}`);
  const rows = w.rows.slice(0, 3).map((r) => `<li>${line(r)}</li>`).join("");
  return w.held ? `<p class="ow-note">${esc(w.held)}</p>`
    : w.recalled ? `<p class="ow-note">${esc(w.recalled)}</p>${listShows({ ...w, recalled: null }, tag)}`
    : w.needs ? `<p class="ow-note">${esc(needSaid(w.needs))}</p>`
    : w.total ? `<p class="ow-tag">${tag} · ${w.total}</p><ul class="ow-stock-l">${rows}</ul>${w.total > 3 ? `<p class="ow-note">And ${w.total - 3} more.</p>` : ""}`
    : `<p class="ow-note">${esc(nothingSaid(w))}</p>`;
}

/** One list ready for the owner: its name, the words it came from, why, today's names and Turn it on. Setup shows one step at a time
 *  and has no other room yet, so its names open nothing. */
export const keepCard = (p, { sitting = false, main = true } = {}) => p.check ? `<li class="ow-draft-card yr-list ck-app" data-own-p="${esc(p.key)}" data-check-card>${checkParts(p.check, { guess: p.guess, door: false, buttons: sitting ? signIn("Sign in to open it", main) : null })}</li>` : `<li class="ow-draft-card yr-list yr-ready" data-own-p="${esc(p.key)}">${listTile(p.name)}<p class="yr-name"><b>${esc(p.name)}</b></p>`
  + `<p class="yr-asked">“${esc(p.asked)}”</p>${p.guess ? `<p class="ow-note"><b>My nearest guess.</b> Turn it on only if it is what you meant.</p>` : ""}${p.took?.length ? `<p class="ow-note">${esc(tookSaid(p.took))}</p>` : ""}${p.left?.length ? `<p class="ow-note"><b>It leaves out:</b> ${esc(p.left.map((x) => `“${x}”`).join(", "))}.</p>` : ""}<p class="ow-note">${esc(p.why)}</p>${listShows(p, "Today")}`
  + `<p class="ow-note">${esc(p.said)}</p>`
  + `<div class="ow-row">${needAction(p.needs, { main })}${sitting ? signIn("Sign in to turn it on", main) : `<button class="${main && !needAction(p.needs) ? "ow-yes" : "ow-save"}" type="button" data-own-keep="${esc(p.key)}">Turn it on${needAction(p.needs) ? " for then" : ""}</button>`}</div></li>`;

/** The box a gap is said in (lib/owner_gaps.js). */
export const sayForm = ({ label = "What do you still do by hand, or wish your software did?", main = true, unsure = false } = {}) =>
  `<form class="yr-say" data-gap-form><label class="yr-say-l" for="yr-say-t">${esc(label)}</label>`
  + `<textarea class="yr-say-t" id="yr-say-t" name="words" rows="3" maxlength="300" data-gap-words placeholder="Say it the way you would say it to us."></textarea>`
  + `<div class="ow-row"><button class="${main ? "ow-yes" : "ow-save"}" type="submit">Tell Hubris</button></div>`
  + `<p class="ow-note">I build what I can from your own files, as a list you can turn on. What I can't build today stays here in your words.${unsure ? " Not sure what to say? Turn on one of the lists below: each is made from your own file." : ""}</p>`
  + `<p class="ow-said" role="status" aria-live="polite" data-gap-said></p></form>`;

const signIn = (label, main = true) => `<button class="${main ? "ow-yes" : "ow-save"}" type="button" data-path-signin>${esc(label)}</button>`;
const STATE = { done: "Done", here: "You are here", next: "Next" };

/** A finished step's tick: its words say it is done too. */
const OK = `<svg class="op-ok" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
export function pathStrip(path) {
  return `<ol class="op-path" aria-label="Getting started">${path.steps.map((s) => `<li class="op-step is-${s.state}"${s.state === "here" ? ' aria-current="step"' : ""}>`
    + `<b>${s.state === "done" ? OK : ""}${esc(s.name)}</b><span class="op-said">${esc(s.said ?? STATE[s.state])}</span></li>`).join("")}</ol>`;
}

/** Each step's headline and its one sentence. The file's own are lib/owner.js setupView's. */
export const HEAD = {
  gap: (p) => (p.soft[0]?.guess ? [`Is ${p.soft[0].name} close to what you meant?`, "Hubris isn't sure. Open it and answer the question on it, or say it another way here."] : p.soft.length ? [`${p.soft[0].name} ${p.soft[0].on ? "is on" : "is what I made of that"}.`, "Open it to see it beside what you said, or say another one here."]
    : p.gaps.length ? ["What you told us is kept. Your files can't answer it yet.", "Say another one here, or build from what your own files show."]
    : p.unseen.length ? ["What your books don't tell you.", "This is going on in your business now, drawn from your own orders and bills. Press Build and Hubris watches for it from here on."]
    : ["What do you still do outside your books?", "Nothing in your files stands out yet. The spreadsheet, the whiteboard, the thing only you know: say one, and Hubris builds from it."]),
  built: ({ words: [w] }) => w.check ? ["Is this what you meant?", "What I'd open is beside what you said. Nothing is open or on until you say so."] : [`${w.name} is ready to turn on.`, w.needs ? `It needs ${w.needs} to show anything. Add that beside this, or turn the list on and it fills once the file is in.`
    : w.total ? "The names on it are your own, from the file you sent. Turn it on if it is what you meant." : "Nobody is on it today. Turn it on if it is what you meant, and it shows names the day somebody is."],
  done: (p) => [`Built: ${p.lists[0].name}.`, "It is running on your own books. Hubris works it out again each time they change, and shows it on Today on the day it says below."],
};

const usd = (cents) => `${cents < 0 ? "-" : ""}$${Math.round(Math.abs(cents) / 100).toLocaleString("en-US")}`;
/** What was sold and when, for the owner to set against what they know, and what to do where it is not right. */
function readCard(r) {
  const years = r.years.length > 1 ? ` ${r.years.map((y) => `${y.year}: ${usd(y.cents)}`).join(" · ")}.` : "";
  return `<div class="op-read"><p class="op-read-n"><b>${usd(r.cents)}</b> sold, ${esc(r.from)} to ${esc(r.to)}</p><p class="ow-note">Added up from ${n(r.lines)} ${r.lines === 1 ? "line" : "lines"}${r.back ? `, with ${usd(-r.back)} of credits and returns taken off` : ""}.${years}</p>`
    + `<p class="ow-note">Is that about what you sold? If not, the file is missing something: some of the dates, or some of your customers.${r.few ? ` It covers about ${r.months === 1 ? "a month" : `${r.months} months`}. That is enough to start, and 12 months or more tells Hubris how often each customer usually orders. Send a longer one any day: it joins this one.` : ""}</p></div>`;
}

/** A name as long as a sentence is cut on the map, and whole on a hover. */
const short = (s) => (String(s ?? "").length > 90 ? `<span title="${esc(s)}">${esc(String(s).slice(0, 80).trimEnd())}…</span>` : esc(s));

/** Each thing their books don't say: what is going on by name, what to do now, Build, and the picture of it. */
const SHOWN = 3;
const toldOf = (u, said) => `<h3>${esc(u.title)}</h3><p>${esc(said.filter(Boolean).join(" "))}</p>${drawPic(u.pic)}`;
function unseenCard(p, { sitting, main = true, label = "From your own files" }) {
  const more = (u) => (u.total > 1 ? `<p>${n(u.total - 1)} more like it.</p>` : "");
  const row = (u, i) => `<li class="op-un">${tile(u.icon)}<div>${toldOf(u, [u.fact, u.act])}${more(u)}</div>`
    + `<div class="op-un-b">${sitting ? signIn("Sign in to build it", main && !i) : `<button class="${main && !i ? "ow-yes" : "ow-save"}" type="button" data-own-keep="${esc(u.key)}" aria-label="Build: ${esc(u.name)}">Build this</button>`}</div></li>`;
  return p.unseen.length ? `<section class="ws-card op-card" data-unseen><header class="ws-card-h"><h2 class="ws-label">${esc(label)}</h2></header><ul class="op-uns">${p.unseen.slice(0, SHOWN).map(row).join("")}</ul></section>` : "";
}

/** What was read, one line, and everything it is made of for whoever wants to check it. */
function readFold(p, { sitting, extra }) {
  const of = (kind) => p.map.kinds.find((k) => k.kind === kind)?.count ?? 0, many = (c, one, more) => `${n(c)} ${c === 1 ? one : more}`, r = p.map.read;
  const rows = p.map.kinds.map((k) => `<tr><th scope="row"><span class="op-kind">${kindTile(k.kind)}${esc(k.name)}</span></th><td class="ws-num">${n(k.count)}</td><td>${short(k.example)}</td><td>${esc(k.connects.join(", "))}</td></tr>`).join("");
  const offers = !sitting && p.map.offers.length ? `<section class="op-offers"><p class="ow-tag">Are these the same?</p>`
    + `<p class="ow-note">Close calls, so they wait for you. A yes joins them everywhere.${p.map.more ? ` ${n(p.map.more)} more wait in Build, under Your business.` : ""}</p><ul class="ob-list">`
    + p.map.offers.map((o) => `<li class="ob-offer"><p class="ws-label">${esc(o.what)}</p><p class="ob-pair"><b>${esc(o.from)}</b> <span aria-hidden="true">→</span> <b>${esc(o.to)}</b></p><p class="ob-why">${esc(o.why)}</p>`
      + `<div class="ow-row"><button type="button" class="ow-save" data-join="${esc(o.key)}" data-join-yes="1">The same</button><button type="button" class="ow-save" data-join="${esc(o.key)}" data-join-yes="0">Not the same</button></div></li>`).join("")
    + `</ul></section>` : "";
  return `<details class="ws-card op-card op-readf" data-read><summary><span><b>What Hubris read</b> ${many(of("customer"), "customer", "customers")}, ${many(of("item"), "item", "items")}, ${esc(r.from)} to ${esc(r.to)}.${r.few ? " A longer history shows more." : ""}</span><span class="op-readf-go">Check it</span></summary>${readCard(r)}`
    + `<div class="ws-scroll op-map"><table class="ws-table"><thead><tr><th scope="col">In your business</th><th scope="col" class="ws-num">How many</th><th scope="col">For example</th><th scope="col">Connects to</th></tr></thead><tbody>${rows}</tbody></table></div>`
    + (extra || offers ? `<div class="op-b">${extra}${offers}</div>` : "") + `</details><p class="ow-note" role="status" aria-live="polite" data-join-said></p>`;
}

const cards = (list, o) => `<ul class="yr-lists">${list.map((p) => keepCard(p, o)).join("")}</ul>`;

/** Whole software made from their words, opened from here. */
const softList = (p, sitting) => (p.soft.length && !sitting ? `<ul class="op-heard">${p.soft.map((x) => `<li><b>${esc(x.name)}</b> ${x.words ? `<q>${esc(x.words)}</q>` : ""}<a class="ws-btn" href="${esc(x.href)}">${x.on ? "Open it" : "Try it"}</a></li>`).join("")}</ul>` : "");

/** What they said that no list is built from yet, kept in their words where they said it. */
const heardList = (gaps) => (gaps.length ? `<ul class="op-heard">${gaps.map((g) => `<li><q>${esc(g.words)}</q><span class="ow-note">${esc(g.stop ? cantSaid(g) : g.when)}</span></li>`).join("")}</ul>` : "");

const ASK = "What do you still do outside your books?";
function gapStage(p, { sitting, extra }) {
  const heard = heardList(p.gaps), main = !p.unseen.length;
  const box = sitting ? `<div class="yr-say"><p class="ow-note">What you say here is kept as yours, so it needs your own sign-in. Your books stay as they are.</p><div class="ow-row">${signIn("Sign in to say it", main)}</div></div>` : sayForm({ label: "The spreadsheet, the whiteboard, the thing only you know. Say one.", main, unsure: main && p.found.length > 0 });
  return unseenCard(p, { sitting })
    + `<section class="ws-card op-card"><header class="ws-card-h"><h2 class="ws-label">${main ? "Say it in your own words" : ASK}</h2></header>${softList(p, sitting)}${heard}${box}</section>`
    + (main && p.found.length ? `<section class="op-found"><p class="ow-tag">Or start from your files</p>${cards(p.found, { sitting, main: false })}</section>` : "")
    + readFold(p, { sitting, extra });
}

function builtStage(p, { sitting, extra }) {
  const waits = p.gaps.filter((g) => g.state === "heard");
  return `<section><p class="ow-tag">${p.words[0].check ? "Made from what you said" : "Ready for you"} · ${p.words.length}</p>${cards(p.words, { sitting })}</section>`
    + `<p class="ow-note">Turning one on sends nothing. You can take it out any time.</p>`
    + (p.soft.length && !sitting ? `<section class="ws-card op-card"><header class="ws-card-h"><h2 class="ws-label">Software of your own</h2></header>${softList(p, sitting)}</section>` : "")
    + (sitting ? "" : `<section class="ws-card op-card">${sayForm({ label: "Not what you meant? Say it another way.", main: false })}</section>`)
    + (p.unseen.length ? unseenCard(p, { sitting, main: false }) : p.found.length ? `<section class="op-found"><p class="ow-tag">Or start from your files</p>${cards(p.found, { sitting, main: false })}</section>` : "")
    + (waits.length ? `<section class="ws-card op-card"><header class="ws-card-h"><h2 class="ws-label">Heard, not built yet</h2></header>${heardList(waits)}</section>` : "")
    + readFold(p, { sitting, extra });
}

function doneStage(p, { staff }) {
  const w = p.lists[0];
  const drawn = w.drawn?.some((r) => r.pic) && !w.held && !w.recalled && !w.needs;
  const rows = drawn ? `<ul class="op-uns">${w.drawn.map((r, i) => `<li class="op-un is-kept">${tile(r.icon)}<div>${toldOf(i ? { ...r, pic: null } : r, [r.fact])}</div></li>`).join("")}</ul>`
    + (w.total > w.drawn.length ? `<p class="ow-note">And ${n(w.total - w.drawn.length)} more.</p>` : "") : listShows(w, "Today");
  return `<section class="ow-draft-card yr-list"><p class="yr-name"><b>${esc(w.name)}</b></p>${drawn ? "" : `<p class="yr-asked">“${esc(w.asked)}”</p>`}${rows}${w.said ? `<p class="ow-note">${esc(w.said)}</p>` : ""}</section>`
    + (staff ? `<p class="ow-note">Today opens once the owner opens it.</p>` : `<div class="ow-row"><button class="ow-yes" type="button" data-open>Open Today</button></div>`)
    + unseenCard(p, { sitting: false, main: false, label: "Build the next one" });
}

const STAGE = { gap: gapStage, built: builtStage, done: doneStage };
/** The step they are on. `extra` is shown with what was read (what the bills turned up). */
export const stageCard = (path, { sitting = false, staff = false, extra = "" } = {}) =>
  `<div class="op-stage" data-stage="${esc(path.stage)}">${STAGE[path.stage](path, { sitting, staff, extra })}<p class="ow-said" role="status" aria-live="polite" data-yours-said></p></div>`;
