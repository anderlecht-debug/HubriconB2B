/**
 * Today (docs/build/HANDS.md): the place an owner works, on the three-part frame (lib/three_part.js). Left: what is open, what
 * waits on somebody, what is handled, each piece of software they turned on, and the week's other work. Middle: the rows.
 * Right: the one that is open, with its work done (lib/today_panes.js).
 *
 *   freshState()                          what this person is looking at: { folder, kinds, open, ticked, notes, prices, typed, off, anyway, all, did }
 *                                         did: { [id]: { row, said, undo } }, steps made here in a piece of software, which leave its folder,
 *                                         failed: [{ id, name, say, folder }], presses that weren't kept, there until read
 *   todayParts(view, st, { cards, phone })  { left, middle, right, line, row }: each part's HTML, so one can be drawn alone
 *   todayScreen(view, st, o)              the whole of it
 *   rowsOf(view, st)                      the rows of the folder they are in, as the kinds ticked leave them
 *     cards: { [folder]: html }, the folders whose middle is a card another file draws (lib/owner_page.js)
 *
 * No total stands on it (BRAND.md v17): a folder says how many wait, a row what it is worth. Loaded by the browser. Pure.
 */
import { NAMED } from "./gap_answers.js";
import { drawn } from "./ai_gate.js";
import { cellSaid } from "./build_stage.js";
import { buildHref } from "./built_table.js";
import { BY_AI, kindTile, listTile, tile } from "./icons.js";
import { MARK } from "./software_card.js";
import { folders, partHead, threePart, ticks } from "./three_part.js";
import { dayShort } from "./day_said.js";
import { nothingOpen } from "./hubris_state.js";
import { pane } from "./today_panes.js";
import { notesHtml } from "./line_names.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const usd = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
export const freshState = () => ({ folder: "open", kinds: [], open: null, ticked: [], notes: {}, prices: {}, typed: {}, off: {}, anyway: {}, all: false, did: {}, failed: [] });

/** The most of their software named at once: the rest is one press away. What is due today comes first. */
const NAMED_AT_ONCE = 12;

const gapRow = (g) => ({ id: g.id, kind: g.kind, pane: g.pane ?? g.kind, ...(g.only ? { only: true, late: g.late, columns: g.columns, cells: g.cells, link: g.link, sub: g.sub } : {}), thing: { kind: g.on.thing, key: g.on.key }, name: g.on.title, title: g.title, icon: g.icon, href: g.on.href, worth: g.worth, stake: g.stake, says: g.says, doubts: g.doubts, pic: g.pic, touches: g.touches, act: g.act, work: g.work, team: g.team, answer: g.answer, built: g.built, press: g.kind === "sheet" ? null : { gap: g.id } });
const awayRow = (h) => ({ ...gapRow({ ...h, touches: h.touches ?? [], act: "" }), done: { said: h.said, did: h.did, until: h.until, state: h.state, mine: h.mine } });
const listRow = (l) => (r) => ({ id: `${l.name}|${r.key}`, kind: r.gap?.kind ?? null, pane: r.work ? r.gap.kind : "list", thing: r.on, name: r.who, title: r.who, sub: r.sub, icon: r.work ? (r.gap.kind === "cost_up" ? "price" : r.kind) : r.kind, href: r.href, worth: r.work ? r.worth : null, stake: r.stake, says: r.says, doubts: r.doubts, work: r.work, form: r.form, link: r.link, columns: l.columns, cells: r.cells, fresh: r.fresh, list: l.name, ai: l.ai, worked: l.worked, look: r.kind, ...(l.only ? { only: true } : {}),
  press: r.gap ? { on: { gap: r.gap.kind, kind: r.on.kind, key: r.on.key, ...(r.gap.item ? { item: r.gap.item } : {}) } } : null, done: r.done ? { ...r.done, state: "handled" } : null });

/** A piece of software of their own (lib/software.js): what needs somebody in it now, and what was just done here. */
const appRow = (a) => (r) => ({ id: `app:${r.key}`, pane: "app", name: r.title, title: r.title, sub: a.name, why: r.why, day: r.day, late: r.late, past: r.past, told: r.told, icon: MARK[a.sort] ?? "list", href: r.href, acts: r.acts ?? [], list: a.name, app: a.id });
/** Their software: what they turned on here, and what their own Claude wrote that reminds (lib/built/remind_run.js), each { on, today }. */
const softwareOf = (view) => [view.software, view.reminders].filter(Boolean);
const appOf = (view, folder) => { for (const s of softwareOf(view)) { const on = (s.on ?? []).find((a) => `app:${a.id}` === folder); if (on) return { ...on, rows: s.today?.find((t) => t.app === on.id)?.rows ?? [] }; } return null; };
const didRow = (d) => ({ ...d.row, done: { said: d.said, state: "handled", undo: d.undo } });
function appRows(view, st, a) {
  const rows = a.rows.map(appRow(a)), did = Object.values(st.did).filter((d) => d.row.app === a.id);
  return [...rows.filter((r) => !st.did[r.id]), ...did.map(didRow)];
}

/** The most pressing first; every one of them where they asked for all, or ticked a kind. */
const openGaps = (view, st) => (st.all || st.kinds.length ? [...(view.gaps ?? []), ...(view.restGaps ?? [])] : view.gaps ?? []);
export function rowsOf(view, st) {
  if (st.folder.startsWith("app:")) { const a = appOf(view, st.folder); return a ? appRows(view, st, a) : []; }
  if (st.folder.startsWith("list:")) { const l = (view.lists ?? []).find((x) => `list:${x.name}` === st.folder); return l ? l.rows.map(listRow(l)) : []; }
  const all = st.folder === "open" ? openGaps(view, st).map(gapRow) : ["waiting", "handled"].includes(st.folder) ? (view.away ?? []).filter((h) => h.state === st.folder).map(awayRow) : [];
  return st.kinds.length ? all.filter((r) => st.kinds.includes(r.kind)) : all;
}
/** The row that is open: in this folder, or the one just answered, which stays until another is opened. */
const openRow = (view, st) => rowsOf(view, st).find((r) => r.id === st.open) ?? (view.away ?? []).filter((h) => h.id === st.open).map(awayRow)[0] ?? [...(view.gaps ?? []), ...(view.restGaps ?? [])].filter((g) => g.id === st.open).map(gapRow)[0] ?? null;

function left(view, st, { cards, names }) {
  const away = view.away ?? [], waits = away.filter((h) => h.state === "waiting").length, on = (key) => st.folder === key, gaps = view.gaps ?? [], n = new Map();
  for (const g of [...gaps, ...(view.restGaps ?? [])]) n.set(g.kind, (n.get(g.kind) ?? 0) + 1);
  const main = [{ key: "open", name: "Open", n: gaps.length + (view.moreGaps ?? 0) + (view.unpaidMore?.more ?? 0) }, ...(waits || on("waiting") ? [{ key: "waiting", name: "Waiting on them", n: waits }] : []), { key: "handled", name: "Handled", n: away.length - waits }];
  const own = (view.lists ?? []).map((l) => ({ key: `list:${l.name}`, name: l.name, n: l.left, mark: l.ai ? BY_AI : "" })).concat(softwareOf(view).flatMap((s) => s.on ?? []).map((a) => ({ key: `app:${a.id}`, name: a.name, n: a.needs }))), more = Object.keys(cards).filter((k) => cards[k]).map((k) => ({ key: k, name: names[k][0], n: names[k][1] }));
  const f = (list) => folders(list.map((x) => ({ ...x, on: on(x.key) })), "data-td-folder");
  const rest = own.slice(NAMED_AT_ONCE), softs = f(own.slice(0, NAMED_AT_ONCE)) + (rest.length ? `<details${rest.some((x) => on(x.key)) ? " open" : ""}><summary>${rest.length} more</summary>${f(rest)}</details>` : "");
  return `<header class="tp-h"><h1 class="td-hi">${esc(view.greeting)}</h1></header>${f(main)}<div class="td-folds">${own.length ? `<div class="td-own"><h2>${view.seat?.map ? "Your lists" : "Your software"}</h2>${softs}</div>` : ""}${more.length ? `<div class="td-own"><h2>This week</h2>${f(more)}</div>` : ""}</div>`
    + (st.folder === "open" && n.size > 1 ? ticks("What it is", [...n].map(([k, c]) => ({ key: k, name: NAMED[k] ?? k, n: c, on: st.kinds.includes(k) })), "data-td-kind") : "");
}

const tag = (r) => (r.done ? `<span class="td-tag is-${r.done.state === "waiting" ? "wait" : "done"}">${esc(r.done.said)}</span>` : `<span class="td-tag is-open">${esc(r.late ? `${NAMED[r.kind]}, late` : NAMED[r.kind] ?? "Open")}</span>`);
const idOf = (i) => `td-r-${i}`;
const opener = (r, i, icon) => `<th scope="row"><button type="button" class="td-o" id="${idOf(i)}" data-td-row="${esc(r.id)}">${icon}<span>${esc(r.title)}${r.sub ? `<small>${esc(r.sub)}</small>` : ""}${r.team && !r.done ? `<small data-team-said>${esc(r.team.line)}</small>` : ""}</span></button></th>`;
const head = (cols) => `<thead><tr>${cols.map((c) => `<th scope="col"${c[1] ? ` class="${c[1]}"` : ""}>${c[0]}</th>`).join("")}</tr></thead>`;

function gapsTable(rows, st, today) {
  const pick = st.folder === "open", ticks = pick && !rows.some((r) => r.only) && rows.some((r) => r.pane !== "sheet"), worth = rows.some((r) => r.worth) || !rows.some((r) => r.only || r.pane === "sheet");
  return `<table class="td-tb">${head([...(ticks ? [[`<span class="sr-only">Tick</span>`, "is-t"]] : []), ["What's going on"], [st.folder === "open" ? "What it is" : "Where it stands", "is-s"], ...(st.folder === "open" ? [] : [["Back", "is-n"]]), ...(worth ? [["At stake", "is-n"]] : [])])}<tbody>`
    + rows.map((r, i) => `<tr${r.id === st.open ? ' aria-current="true"' : ""} data-td-of="${esc(r.id)}">${ticks ? r.pane === "sheet" ? `<td class="is-t"></td>` : `<td class="is-t"><input type="checkbox" data-td-tick="${esc(r.id)}"${st.ticked.includes(r.id) ? " checked" : ""} aria-label="${esc(`Tick ${r.title}`)}"></td>` : ""}${opener(r, i, tile(r.icon))}<td class="is-s">${tag(r)}</td>${pick ? "" : `<td class="is-n">${r.done?.until ? dayShort(r.done.until, today) : ""}</td>`}${worth ? `<td class="is-n">${r.worth ? `<b>${usd(r.worth)}</b>` : ""}</td>` : ""}</tr>`).join("") + `</tbody></table>`;
}
/** A list of theirs, with its own columns: the first four, as Build shows them. */
function listTable(l, rows, st, today) {
  const cell = (c, v) => `<td class="${c.type === "words" ? "is-w" : "is-n"}">${esc(cellSaid(v, c, today))}</td>`;
  return `<table class="td-tb is-list">${head([["Name"], ...l.columns.map((c) => [esc(c.label), c.type === "words" ? "is-w" : "is-n"]), [`<span class="sr-only">Done</span>`, "is-s"]])}<tbody>`
    + rows.map((r, i) => `<tr${r.id === st.open ? ' aria-current="true"' : ""} data-td-of="${esc(r.id)}">${opener(r, i, kindTile(r.look))}${l.columns.map((c, j) => cell(c, r.cells[j])).join("")}<td class="is-s">${r.done ? tag(r) : r.fresh ? `<span class="td-tag is-wait">New</span>` : ""}</td></tr>`).join("") + `</tbody></table>`;
}
/** What needs somebody in one piece of software: what it is, why, and by when. */
function appTable(rows, st, today) {
  return `<table class="td-tb is-list">${head([["Name"], ["Why it's here", "is-w"], ["Day", "is-n"]])}<tbody>` + rows.map((r, i) => `<tr${r.id === st.open ? ' aria-current="true"' : ""} data-td-of="${esc(r.id)}">${opener({ ...r, sub: "" }, i, tile(r.icon))}<td class="is-w is-why">${r.done ? tag(r) : esc(r.why)}</td><td class="is-n">${r.day ? dayShort(r.day, today) : ""}</td></tr>`).join("") + `</tbody></table>`;
}
/** What wasn't kept, each by the row it was pressed on, until they have read it or that row's press goes through: a later one that is kept doesn't cover it. */
const failedList = (st) => (st.failed?.length ? `<ul class="td-failed" aria-label="Not kept">${st.failed.map((f, i) => `<li data-td-failed="${esc(f.id ?? "")}"><p><b>${esc(f.name)}.</b> ${esc(f.say)}</p>${f.id ? `<button type="button" class="ws-btn" data-td-see="${i}">Go to it</button>` : ""}<button type="button" class="ws-btn" data-td-read="${i}">OK</button></li>`).join("")}</ul>` : "");
const none = (words, act = "") => `<div class="td-none"><p>${esc(words)}</p>${act}</div>`;

function middle(view, st, { cards, names, files, act = "" }) {
  // on files older than this business ever leaves them, what is under it is how things stood then, and it says so first
  const old = view.stale ? `<div class="td-old" data-td-old><p><b>Your files stop on ${dayShort(view.stale.day, view.calendar)}, ${view.stale.days.toLocaleString("en-US")} days ago.</b> What you see here is how things stood that day.</p>${files}</div>` : "";
  const said = `<p class="td-said" role="status" aria-live="polite" data-td-said data-said data-first-said data-yours-said></p>${failedList(st)}${old}`;
  if (cards[st.folder]) return partHead(names[st.folder][0]) + said + `<div class="td-card">${cards[st.folder]}</div>`;
  const rows = rowsOf(view, st);
  if (st.folder.startsWith("list:")) {
    const l = view.lists.find((x) => `list:${x.name}` === st.folder), at = l.href ?? buildHref(l.name), change = `<a class="ws-btn" href="${esc(at)}">${l.only ? "Open it" : "Change it"}</a>`;
    const why = l.only ? l.why : l.held ?? (l.needs ? (/\.$/.test(l.needs) ? l.needs : `This one needs your ${l.needs}.`) : null);
    return partHead(l.name, change, l.ai ? BY_AI : "") + said + (l.counted ? `<p class="ow-note" data-counted-to>${esc(l.counted)}</p>` : "") + notesHtml(l.doubts ?? [], { may: !l.only }) + (l.worked && !why && rows.length ? `<p class="by-ai-w" data-worked>${esc(l.worked)}</p>` : "") + (why ? none(why, l.needs ? files : "") : rows.length ? listTable(l, rows, st, view.calendar) + (l.total > rows.length ? `<p class="td-foot"><a href="${esc(at)}">See all ${l.total.toLocaleString("en-US")}</a></p>` : "") : none("Nobody is on it today."));
  }
  if (st.folder.startsWith("app:")) {
    const a = appOf(view, st.folder), more = a.needs - a.rows.length;
    return partHead(a.name, `<a class="ws-btn" href="${esc(a.href)}">Open it</a>`) + said + (rows.length ? appTable(rows, st, view.calendar) + (more > 0 ? `<p class="td-foot"><a href="${esc(a.href)}">See all ${a.needs.toLocaleString("en-US")}</a></p>` : "") : none("Nothing in it needs anybody right now."))
      + (a.claude ? `<p class="td-foot">What stands in quotes was typed into it, or written by ${view.seat?.map ? "the company's" : "your"} LLM.</p>` : "") + (a.notes ?? []).map((t) => `<p class="td-foot">${esc(t)}</p>`).join("");
  }
  const n = st.ticked.length, acts = st.folder === "open" && rows.some((r) => r.pane !== "sheet") && !view.seat?.map ? `<button type="button" class="ws-btn" data-td-done${n ? "" : " disabled"}>${n > 1 ? `Mark ${n} handled` : "Mark handled"}</button>` : "";
  // the count beside Open is what this table can show: the rest is one press away, and past what a screen carries it says so
  const hidden = st.folder !== "open" || st.kinds.length ? 0 : (view.gaps ?? []).length + (view.moreGaps ?? 0) + (view.unpaidMore?.more ?? 0) - rows.length, rest = (view.restGaps ?? []).length;
  const next = hidden > 0 && !st.all && rest ? `<p class="td-foot"><button type="button" class="ws-btn" data-td-all>Show all ${(rows.length + rest).toLocaleString("en-US")}</button></p>` : hidden > 0 ? `<p class="td-foot">${hidden.toLocaleString("en-US")} more come up as you handle these.</p>` : "";
  return partHead({ open: "Open, most pressing first", waiting: "Waiting on them", handled: "Handled" }[st.folder] ?? "", acts) + said
    + (rows.length ? gapsTable(rows, st, view.calendar) + next : st.folder === "open" ? none(nothingOpen(view), act + files) : none("Nothing here."))
    + (st.folder === "open" && rows.length && !old ? `<p class="td-foot">${esc(view.first?.from ?? view.from ?? "")} ${files}</p>` : "");
}

export function todayParts(view, st, o) {
  const row = openRow(view, st), rows = rowsOf(view, st).length, blank = `<div class="td-none"><p>${rows ? "Press a row to open it." : st.folder === "open" ? "What you can do about each one shows here." : "Nothing in this one yet."}</p></div>`;
  const by = (html) => drawn(html, view.ai_words);   // the words their own AI wrote, marked (lib/ai_gate.js)
  return { left: by(left(view, st, o)), middle: by(middle(view, st, o)), right: by(cards(o, st) ? "" : row ? pane(row, st, { today: view.calendar, stale: view.stale ?? null, owner: Boolean(view.ai), wrote: wroteFor(view, row) }) : blank), row };
}
/** What their LLM has written for this gap (lib/built/requests.js), once Build it was pressed on it; or null. */
function wroteFor(view, row) {
  const asked = row && (view.yours?.gaps?.list ?? []).find((g) => g.of === row.id)?.id;
  return (asked && (view.answers ?? []).find((a) => a.gap === asked)) || null;
}
const cards = (o, st) => Boolean(o.cards[st.folder]);
export function todayScreen(view, st, o) {
  const p = todayParts(view, st, o);
  return `<div class="td" data-state="${esc(view.state)}"${view.seat?.map ? " data-staff" : ""}>${threePart({ name: "today", left: p.left, middle: p.middle, right: p.right || " ", line: o.line ?? "", open: false })}</div>`;
}
/** Which row is open when nobody has chosen: the first, beside the list. On a phone the list is read first. */
export function settle(view, st, { phone = false } = {}) {
  const has = st.folder === "open" || ["waiting", "handled"].includes(st.folder) || (view.lists ?? []).some((l) => `list:${l.name}` === st.folder) || Boolean(appOf(view, st.folder)) || st.folder.startsWith("card:");
  if (!has) st.folder = "open";
  // the page the owner gave them, or the work, is what somebody on staff lands on: once, then where they go is theirs
  if (view.opens && !st.been) st.folder = view.opens;
  st.been = true;
  const gaps = [...(view.gaps ?? []), ...(view.restGaps ?? [])];
  st.ticked = st.ticked.filter((id) => gaps.some((g) => g.id === id));
  st.kinds = st.kinds.filter((k) => gaps.some((g) => g.kind === k));
  if (!openRow(view, st)) st.open = phone ? null : rowsOf(view, st)[0]?.id ?? null;
  return st;
}
export { listTile };
