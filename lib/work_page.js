/**
 * Work on a list, drawn (docs/build/WORK.md; lib/work.js works it out): who has each row on the list's own screen, the
 * form that gives rows out or marks them, one row's history, and Today's part. The screen of a list is drawn on the
 * server and Today in the browser, so nothing here needs either.
 *
 *   STATES                    the three a row can be in, as people read them
 *   workParts(board)          the pieces a list's table is drawn with (lib/tool_page.js, lib/owner_tool.js): { top,
 *                             card(kind, key, href), tickAll, head, tick(x), cell(x, href), around(html), panel(kind, key), after }
 *   todayCard(w)              Today's part: what is yours, each with its buttons, then each list your people work on
 *
 * assets/owner-work.js sends the forms. A state is always said in words, never by colour alone.
 */
import { BY_AI } from "./icons.js";
export const STATES = { todo: "To do", waiting: "Waiting", done: "Done" };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
const usd = (v) => `$${v.toLocaleString("en-US", { minimumFractionDigits: Math.abs(v) < 100 && v % 1 ? 2 : 0, maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 })}`;
const n = (x) => x.toLocaleString("en-US");
const said = (p) => { const s = p === "left_usd" ? "left to pay" : String(p).replace(/_usd$/, "").replace(/_/g, " "); return s.charAt(0).toUpperCase() + s.slice(1); };
const chip = (words, cls = "") => `<span class="ws-state${cls ? ` ${cls}` : ""}">${esc(words)}</span>`;
const stateChip = (w) => chip(STATES[w.state], `wo-${w.state}`);
const dueSaid = (w) => (w.due && w.state !== "done" ? (w.late ? `${chip("Late", "wo-late")} was due ${esc(day(w.due))}` : `due ${esc(day(w.due))}`) : "");

/** The files' last day, where a file is why; nothing for something entered by hand. */
const filesTo = (to) => (to ? `, on files to ${day(to)}` : "");
/** One line of a row's history, in words. */
export function lineSaid({ by, did }) {
  if ("closed" in did) return did.changed ? "Closed by itself: the list was changed, and this is no longer on it." : `Closed by itself: no longer on the list${filesTo(did.closed)}.`;
  if ("reopened" in did) return did.changed ? "Opened again: the list was changed, and this is back on it." : `Opened again: back on the list${filesTo(did.reopened)}.`;
  if ("left" in did) return `${did.left ?? "Whoever had it"} left your people, so nobody has it.`;
  const parts = [];
  if ("who" in did) parts.push(did.who == null ? "left it with nobody" : did.self ? "took it" : `gave it to ${did.who}`);
  if (did.state) parts.push(`marked it ${STATES[did.state].toLowerCase()}`);
  if ("due" in did) parts.push(did.due ? `set it due ${day(did.due)}` : "took the due day off");
  if ("note" in did) parts.push(did.note == null ? "left a note" : did.note ? `wrote “${did.note}”` : "took the note off");
  return `${by} ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]}.`;
}

const withSaid = (p) => `${p.id == null ? "With nobody" : esc(p.name)}: ${n(p.n)}${p.waiting || p.late ? ` (${[p.waiting ? `${n(p.waiting)} waiting` : "", p.late ? `${n(p.late)} late` : ""].filter(Boolean).join(", ")})` : ""}`;
const openSaid = (t) => `<b>${n(t.open)}</b> still open${t.usd != null ? `, ${esc(said(t.column).toLowerCase())} <b>${esc(usd(t.usd))}</b>` : ""}`;

const input = (label, box, cls = "") => `<label class="ob-in${cls}"><span class="ob-in-l">${label}</span>${box}</label>`;
const options = (list, chosen) => list.map(([v, words, off]) => `<option value="${esc(v)}"${v === chosen ? " selected" : ""}${off ? " disabled" : ""}>${esc(words)}</option>`).join("");
const NOTE = "Whoever has it reads this.";
const attrs = (list, r) => `data-list="${esc(list)}" data-kind="${esc(r.kind)}" data-key="${esc(r.key)}" data-at="${esc(r.at)}"`;

export function workParts(b) {
  if (!b) return null;
  const picks = b.picks.map((p) => [p.id, `${p.id === b.me ? `${p.name === "The owner" ? "You" : `${p.name} (you)`}` : p.name}${p.can ? "" : ": can't open this list"}`, !p.can]);
  // whoever has it stays the choice shown, even one no longer on the list of people
  const known = (id) => !id || ["", "me", ...picks.map(([p]) => p)].includes(id);
  const whose = (chosen, same, name) => `<select name="who">${same ? options([["as is", "As it is"]], "as is") : ""}${options(b.gives ? [["", "Nobody"], ...picks, ...(known(chosen) ? [] : [[chosen, name]])] : [["", "Nobody"], ["me", "You"]], chosen)}</select>`;
  const states = (chosen, same) => `<select name="state">${same ? options([["as is", "As it is"]], "as is") : ""}${options(Object.entries(STATES), chosen)}</select>`;
  const out = `<p class="ow-note" role="status" aria-live="polite" data-work-said></p>`;
  const history = (r) => (r.log.length ? `<ol class="wo-log">${r.log.map((l) => `<li><span class="ws-label">${esc(day(l.day))}</span> ${esc(lineSaid(l))}</li>`).join("")}</ol>` : "");
  return {
    /** What is still open. ticks: this screen has the bar that changes ticked rows; without it each row opens its own form. */
    top: (ticks = true) => `<section class="ws-card wo-top" aria-label="Who has what"><p class="wo-open">${openSaid(b)}${b.done ? `, ${n(b.done)} marked done` : ""}.</p>${b.by.some((p) => p.id != null) ? `<p class="wo-by">${b.by.map(withSaid).join(" · ")}</p>` : `<p class="wo-by">Nobody has any of these yet. ${ticks ? `Tick a few and ${b.gives ? "give them to someone" : "take them"}.` : `Under Who has it, open one to ${b.gives ? "give it to someone" : "take it"}.`}</p>`}</section>`,
    /** The same on a card of a board or a calendar (lib/board_page.js). */
    card(kind, key, href) {
      const r = b.row(kind, key);
      return r ? `<div class="bd-who${r.who || r.state !== "todo" ? "" : " is-none"}"><dt>Who has it</dt><dd><a href="${esc(href)}" data-work-open>${r.who ? esc(r.name) : "Nobody"}</a>${r.who || r.state !== "todo" ? ` ${stateChip(r)}` : ""}${r.due && r.state !== "done" ? ` <span class="wo-due">${dueSaid(r)}</span>` : ""}</dd></div>` : "";
    },
    tickAll: '<th scope="col" class="bs-tick"><input type="checkbox" data-work-all aria-label="Tick every one on this screen"></th>',
    head: '<th scope="col">Who has it</th>',
    tick(kind, key) {
      const r = b.row(kind, key);
      return `<td role="cell" class="bs-tick">${r?.may ? `<input type="checkbox" data-work-tick ${attrs(b.list, r)} aria-label="${esc(`Tick ${r.title}`)}">` : ""}</td>`;
    },
    cell(kind, key, href) {
      const r = b.row(kind, key);
      if (!r) return '<td role="cell"></td>';
      const has = r.who || r.state !== "todo" || r.due || r.note;
      return `<td role="cell" data-l="Who has it" class="wo-cell"><a href="${esc(href)}" data-work-open>${r.who ? esc(r.name) : "Nobody"}</a>${has ? ` ${stateChip(r)}` : ""}${r.due && r.state !== "done" ? ` <span class="wo-due">${dueSaid(r)}</span>` : ""}${r.blind ? `<p class="wo-n">Can't open this list any more.</p>` : ""}${r.note ? `<p class="wo-n">“${esc(r.note)}”</p>` : ""}</td>`;
    },
    around: (html) => `<form class="wo-bar" data-work="many" data-list="${esc(b.list)}"><p class="ws-label" data-work-count>Tick the ones to change</p>${input("Who has it", whose(null, true))}${input("State", states(null, true))}${input("Due", `<input type="date" name="due" min="${esc(b.today)}">`)}${input(`Note <i>${NOTE}</i>`, '<input name="note" maxlength="300" autocomplete="off">', " wo-note")}<button type="submit" class="ws-btn ws-btn-1">Save</button>${out}</form>${html}`,
    /** One row: its form, filled as it stands, and what has happened to it. named: it stands alone, so it says whose it is. */
    panel(kind, key, named = false) {
      const r = b.row(kind, key);
      if (!r) return "";
      const form = r.may ? `<form class="wo-one" data-work="one" ${attrs(b.list, r)}>${input("Who has it", whose(r.mine && !b.gives ? "me" : r.who ?? "", false, r.name))}${input("State", states(r.state, false))}${input("Due", `<input type="date" name="due" value="${esc(r.due ?? "")}">`)}${input(`Note <i>${NOTE}</i>`, `<textarea name="note" rows="2" maxlength="300">${esc(r.note)}</textarea>`)}<button type="submit" class="ws-btn ws-btn-1">Save</button>${out}</form>`
        : `<p class="wo-by">${esc(r.name)} has this one. ${stateChip(r)} ${dueSaid(r)}</p>`;
      return `<section class="wo-panel" data-work-panel aria-label="${esc(`Who has ${r.title}`)}">${named ? `<h2 class="ws-details-t">${esc(r.title)}</h2>` : ""}${form}${history(r)}</section>`;
    },
    after: b.closed.length ? `<section class="ws-card wo-closed"><header class="ws-card-h"><h2 class="ws-label">Closed by itself</h2><p class="ws-label ws-count">Last 30 days</p></header><ul class="wo-l">${b.closed.map((c) => `<li><a href="${esc(c.href)}">${esc(c.title)}</a>, ${esc(day(c.off.day))}: ${c.off.changed ? "the list was changed, and it is no longer on it" : `no longer on this list${esc(filesTo(c.off.to))}`}.${c.name ? ` ${c.mine ? "You" : esc(c.name)} had it${c.state === "done" ? " and marked it done" : ""}.` : ""}${history(c) ? `<details><summary>What happened</summary>${history(c)}</details>` : ""}</li>`).join("")}</ul></section>` : "",
  };
}

// ── Today ──
/** One of yours: what it is, then a note and its state in one tap. Enter in the note keeps the note and leaves the state. */
function mineRow(r) {
  const to = Object.entries(STATES).filter(([k]) => k !== r.state).map(([k, words]) => `<button type="submit" class="ws-btn" name="state" value="${k}">${esc(words)}</button>`).join("");
  return `<li class="wo-mine"><p class="wo-t"><a href="${esc(r.href)}">${esc(r.title)}</a>${r.usd != null ? ` <span class="ws-num">${esc(usd(r.usd))}</span>` : ""}</p>`
    + `<p class="wo-by">${r.state === "todo" ? "" : `${stateChip(r)} `}${r.due ? `${dueSaid(r)} · ` : ""}<a href="${esc(r.listHref)}">${esc(r.list)}</a></p>`
    + `<form class="wo-do" data-work="mine" ${attrs(r.list, r)}><input name="note" maxlength="300" autocomplete="off" value="${esc(r.note)}" placeholder="Add a note" aria-label="${esc(`Note on ${r.title}`)}"><div class="wo-b"><button type="submit" class="ws-btn">Save note</button>${to}</div><p class="ow-note" role="status" aria-live="polite" data-work-said></p></form></li>`;
}

export function todayCard(w) {
  if (!w) return "";
  const { mine, closed, lists, news } = w, card = (tag, h, body, id) => `<section class="ow-ready is-on ow-stock wo-card" data-work-card="${id}"><div class="ow-ready-w"><p class="ow-tag">${esc(tag)}</p><h2 class="ow-paste-h">${esc(h)}</h2>${body}</div></section>`;
  const gone = closed.length ? `<ul class="ow-stock-l wo-gone">${closed.map((c) => `<li>${esc(c.title)} closed by itself on ${esc(day(c.day))}: it is no longer on ${esc(c.list)}.</li>`).join("")}</ul>` : "";
  const yours = mine.total || closed.length ? card(`MINE${mine.total ? ` · ${n(mine.total)}` : ""}`, mine.total ? `${n(mine.total)} ${mine.total === 1 ? "is" : "are"} yours to finish.` : "Nothing is left that was yours.",
    `<p class="ow-said" role="status" aria-live="polite" data-work-said tabindex="-1"></p>${mine.total ? `<ul class="wo-l">${mine.rows.map(mineRow).join("")}</ul>` : ""}${mine.total > mine.rows.length ? `<p class="ow-note">And ${n(mine.total - mine.rows.length)} more, on their lists.</p>` : ""}${gone}`, "mine") : "";
  const team = lists.length ? card("Who has what", "Your lists, and who is on them.",
    `<ul class="wo-l">${lists.map((l) => `<li><p class="wo-t"><a href="${esc(l.href)}">${esc(l.name)}</a>${l.ai ? BY_AI : ""}</p><p class="wo-by">${openSaid(l)}. ${l.by.map(withSaid).join(" · ")}</p></li>`).join("")}</ul>`
    + (news.length ? `<p class="ow-tag">Since last week</p><ul class="ow-stock-l">${news.map((x) => `<li>${esc(day(x.day))}, <a href="${esc(x.href)}">${esc(x.title)}</a>: ${esc(x.lines.map(lineSaid).join(" Before that: "))}</li>`).join("")}</ul>` : ""), "team") : "";
  return yours + team;
}
