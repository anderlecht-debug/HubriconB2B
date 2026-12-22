/**
 * A tool's board and calendar drawn (lib/tool.js, blocks `board` and `calendar`): a panel of columns or of days, each
 * thing a card with its name, up to four of its properties and, where it may be moved, a Move button.
 *
 *   boardCard(b, { kind, thing, open, all, who })    the columns, each with how many it holds and what they add up to
 *   calendarCard(b, { kind, thing, open, turn, all, who })   the month or the week, with what has no day yet under it
 *
 * open(key) is where a card's name leads; turn({ at, span }) the address of another month or week, without which the
 * calendar stays where it is; all the address of the whole list; who(key) the line that says who has it, where the
 * owner gives rows out (lib/work_page.js). A card is dragged with a mouse; the Move button does the same by keyboard and on a phone
 * (assets/board.js), so nothing here can only be dragged. What each card may be moved to is written on its column by
 * the server, which checks the move again (lib/owner_business.js moveAnswer). Pure: strings in, a string out.
 */
import { propSaid } from "./tool.js";
import { shown } from "./tool_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const num = (n) => n.toLocaleString("en-US");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const weekday = (iso) => WEEK[new Date(`${iso}T00:00:00Z`).getUTCDay()];
const daySaid = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
/** Things drawn in one day of a month before the rest are a link to that week. */
const IN_DAY = 4;

/** One thing: its name, what is shown of it, and the button that moves it. was: what the page says now, sent back with a move. */
function cardOf(x, b, { was, open, can, who }) {
  const values = b.show.map((p, i) => ({ p, v: x.values[i] })).filter(({ v }) => v != null && v !== "");
  const has = who?.(x.key) ?? "";
  return `<li class="bd-card" data-card="${esc(x.key)}" data-was="${esc(was ?? "")}" data-title="${esc(x.title)}"${can ? ' draggable="true"' : ""}><a class="bd-t" draggable="false" href="${esc(open(x.key))}">${esc(x.title)}</a>`
    + (x.late ? `<p class="bd-late">${LATE}</p>` : "")
    + (values.length || has ? `<dl class="bd-v">${values.map(({ p, v }) => `<div><dt>${esc(cap(propSaid(p.property)))}</dt><dd>${shown(v, p)}</dd></div>`).join("")}${has}</dl>` : "")
    + (can ? `<button type="button" class="ws-btn bd-m" data-move aria-haspopup="dialog" aria-label="Move ${esc(x.title)}">Move</button>` : "") + "</li>";
}
/** A run of a tool with nothing on it to move, and why: for a look at a tool still being built. */
export const heldStill = (r, why) => ({ ...r, blocks: r.blocks.map((b) => (b.move ? { ...b, move: { can: false, why }, ...(b.columns ? { columns: b.columns.map((c) => ({ ...c, to: [] })) } : {}) } : b)) });
const LATE = '<span class="ws-state wo-late">Late</span>';
/** What is not drawn is said, with the way to where it all is. */
const more = (n, all) => (n > 0 ? `<p class="bd-more">${num(n)} more${all ? `, in <a href="${esc(all)}">the whole list</a>` : ", not drawn"}</p>` : "");
const still = (b) => (b.move.can ? "" : `<p class="bd-why">${esc(b.move.why)}</p>`);

export function boardCard(b, { kind, thing, open, all: list = null, who = null }) {
  const name = `By ${propSaid(b.by)}`, all = b.columns.reduce((n, c) => n + c.n, 0);
  const columns = b.columns.map((c, i) => {
    const can = c.to.length > 0, title = c.rest ? `${num(c.rest)} more` : c.at == null ? `No ${propSaid(b.by)}` : cap(c.at);
    return `<section class="bd-col" aria-labelledby="bd-${esc(b.id)}-${i}"${c.at == null ? "" : ` data-at="${esc(c.at)}"`} data-to="${esc(JSON.stringify(c.to))}"><header class="bd-h"><h3 id="bd-${esc(b.id)}-${i}">${esc(title)}</h3><span class="bd-n">${num(c.n)}</span>${c.late ? `<span class="bd-lates">${num(c.late)} late</span>` : ""}${b.measure && c.value != null ? `<span class="bd-sum">${shown(c.value, b.measure)}</span>` : ""}</header>`
      + `<ul class="bd-l">${c.cards.map((x) => cardOf(x, b, { was: c.rest ? x.at : c.at, open, can, who })).join("")}</ul>${more(c.n - c.cards.length, list)}</section>`;
  }).join("");
  return `<section class="ws-card bd" data-board data-kind="${esc(kind)}" data-prop="${esc(b.by)}"><header class="ws-card-h"><h2 class="ws-label">${esc(name)}</h2><p class="ws-label ws-count">${num(all)}</p></header>${still(b)}`
    + `<div class="bd-cols" tabindex="0" role="region" aria-label="${esc(`${thing.plural} ${name.toLowerCase()}`)}">${columns}</div></section>`;
}

export function calendarCard(b, { kind, thing, open, turn = null, all = null, who = null }) {
  const week = b.span === "week", can = b.move.can;
  const name = week ? `${daySaid(b.from)} to ${daySaid(b.to)}, ${b.to.slice(0, 4)}` : `${MONTHS[+b.from.slice(5, 7) - 1]} ${b.from.slice(0, 4)}`;
  const go = (at, span, words, { here = false, label = null } = {}) => `<a class="ws-btn" href="${esc(turn({ at, span }))}"${here ? ' aria-current="true"' : ""}${label ? ` aria-label="${esc(label)}"` : ""}>${words}</a>`;
  const nav = turn ? `<nav class="cal-nav" aria-label="${esc(`${thing.plural} by ${propSaid(b.date)}`)}">${go(b.before, b.span, "←", { label: week ? "The week before" : "The month before" })}${go(null, b.span, "Today")}${go(b.next, b.span, "→", { label: week ? "The week after" : "The month after" })}<span class="cal-span">${go(b.at, "month", "Month", { here: !week })}${go(b.at, "week", "Week", { here: week })}</span></nav>` : "";
  const days = b.days.map((d) => {
    const drawn = week ? d.things : d.things.slice(0, IN_DAY), left = d.n - drawn.length;
    return `<li class="cal-day${d.outside ? " is-out" : ""}${d.today ? " is-today" : ""}${d.n ? "" : " is-empty"}" data-day="${d.day}"><p class="cal-d"><time datetime="${d.day}"><span class="cal-w">${weekday(d.day)}, ${daySaid(d.day)}</span><span class="cal-x" aria-hidden="true">${+d.day.slice(8, 10)}</span></time>${d.today ? '<span class="cal-now">Today</span>' : ""}</p>`
      + `<ul class="bd-l">${drawn.map((x) => cardOf(x, b, { was: d.day, open, can, who })).join("")}</ul>${left > 0 ? (turn && !week ? `<p class="bd-more"><a href="${esc(turn({ at: d.day, span: "week" }))}">${num(left)} more</a></p>` : more(left, all)) : ""}</li>`;
  }).join("");
  const clear = can && b.move.clear;
  const tray = b.undated.n || clear ? `<section class="cal-tray" aria-labelledby="cal-${esc(b.id)}-t"${clear ? ' data-day=""' : ""}><header class="bd-h"><h3 id="cal-${esc(b.id)}-t">No ${esc(propSaid(b.date))} yet</h3><span class="bd-n">${num(b.undated.n)}</span></header><ul class="bd-l">${b.undated.things.map((x) => cardOf(x, b, { was: "", open, can, who })).join("")}</ul>${more(b.undated.n - b.undated.things.length, all)}</section>` : "";
  return `<section class="ws-card bd cal${week ? " is-week" : ""}" data-calendar data-kind="${esc(kind)}" data-prop="${esc(b.date)}" data-prop-said="${esc(propSaid(b.date))}"${clear ? " data-clear" : ""}><header class="ws-card-h cal-h"><h2 class="cal-t">${esc(name)}</h2><p class="ws-label ws-count">${num(b.total)} this ${b.span}</p>${b.late ? `<p class="bd-lates">${turn ? `<a href="${esc(turn({ at: b.late.at, span: b.span }))}">${num(b.late.n)} late</a>` : `${num(b.late.n)} late`}</p>` : ""}${nav}</header>${still(b)}`
    + `<div class="cal-week" aria-hidden="true">${WEEK.map((w) => `<span>${w.slice(0, 3)}</span>`).join("")}</div><ol class="cal-days">${days}</ol>${b.total ? "" : `<p class="ws-empty cal-none">Nothing this ${b.span}.${b.near ? ` The closest is ${turn ? `<a href="${esc(turn({ at: b.near, span: b.span }))}">` : ""}${daySaid(b.near)}, ${b.near.slice(0, 4)}${turn ? "</a>" : ""}.` : ""}</p>`}${tray}</section>`;
}
