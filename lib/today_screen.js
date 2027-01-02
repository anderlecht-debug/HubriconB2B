/**
 * Today (docs/build/HANDS.md): the place an owner works, on the three-part frame (lib/three_part.js). Left: Today, each piece of
 * software they turned on, and the week's other work. Middle: what their software says today and what their rules told, then what is missing (what they said,
 * then the lists they keep by hand: docs/build/GAPS.md), then what waits for a yes. Right: the one that is open (lib/today_panes.js).
 *
 *   freshState()                          what this person is looking at: { folder, open, did, failed }
 *                                         did: { [id]: { row, said, undo } }, steps made here in a piece of software, which leave its folder,
 *                                         failed: [{ id, name, say, folder }], presses that weren't kept, there until read
 *   todayParts(view, st, { cards, phone })  { left, middle, right, line, row }: each part's HTML, so one can be drawn alone
 *   todayScreen(view, st, o)              the whole of it
 *   rowsOf(view, st)                      the rows of the folder they are in: under Today, their software's and then what is missing
 *     cards: { [folder]: html }, the folders whose middle is a card another file draws (lib/owner_page.js)
 *
 * No total stands on it (BRAND.md v17): a folder says how many wait. Loaded by the browser. Pure.
 */
import { drawn } from "./ai_gate.js";
import { cellSaid } from "./build_stage.js";
import { buildHref } from "./built_table.js";
import { BY_AI, kindTile, listTile, tile } from "./icons.js";
import { MARK } from "./software_card.js";
import { NONE_YET, missingRows } from "./onboarding_page.js";
import { folders, partHead, threePart } from "./three_part.js";
import { dayShort } from "./day_said.js";
import { nothingOpen } from "./hubris_state.js";
import { pane } from "./today_panes.js";
import { notesHtml } from "./line_names.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const freshState = () => ({ folder: "open", open: null, did: {}, failed: [] });

/** The most of their software named at once: the rest is one press away. What is due today comes first. */
const NAMED_AT_ONCE = 12;

/** What is missing, as a row: what they said, or a list they keep by hand with what its sheet proves. */
const gapRow = (g) => ({ id: g.id, asked: g.asked ?? g.id, pane: "gap", name: g.about?.title ?? "", title: g.title, icon: g.icon, href: g.href ?? null, brief: g.brief ?? null, says: g.says, all: g.all ?? null, facts: g.facts ?? null });
/** A job or a quote on the Today of somebody on their people (lib/staff_today.js): its own figures, and the way to its page. */
const jobRow = (g) => ({ ...g, pane: "list", thing: { kind: g.on.thing, key: g.on.key }, name: g.on.title, href: g.on.href, press: null, done: null });
const listRow = (l) => (r) => ({ id: `${l.name}|${r.key}`, pane: "list", thing: r.on, name: r.who, title: r.who, sub: r.sub, icon: r.kind, href: r.href, doubts: r.doubts, form: r.form, link: r.link, columns: l.columns, cells: r.cells, fresh: r.fresh, list: l.name, ai: l.ai, worked: l.worked, look: r.kind, ...(l.only ? { only: true } : {}), done: r.done ? { ...r.done, state: "handled" } : null });

/** A piece of software of their own (lib/software.js): what needs somebody in it now, and what was just done here. */
const appRow = (a) => (r) => ({ id: `app:${r.key}`, pane: "app", name: r.title, title: r.title, sub: a.name, why: r.why, day: r.day, late: r.late, past: r.past, told: r.told, note: r.note ?? null, icon: MARK[a.sort] ?? "list", href: r.href, acts: r.acts ?? [], list: a.name, app: a.id });
/** Their software: what they turned on here, and what their own Claude wrote that reminds (lib/built/remind_run.js), each { on, today }. */
const softwareOf = (view) => [view.software, view.reminders].filter(Boolean);
const appOf = (view, folder) => { for (const s of softwareOf(view)) { const on = (s.on ?? []).find((a) => `app:${a.id}` === folder); if (on) return { ...on, rows: s.today?.find((t) => t.app === on.id)?.rows ?? [] }; } return null; };
const didRow = (d) => ({ ...d.row, done: { said: d.said, state: "handled", undo: d.undo } });
function appRows(view, st, a) {
  const rows = a.rows.map(appRow(a)), did = Object.values(st.did).filter((d) => d.row.app === a.id);
  return [...rows.filter((r) => !st.did[r.id]), ...did.map(didRow)];
}

/** What a rule of theirs told this person in the last week (lib/rule_book.js rulesView): "tell me on Today" stands on Today, each under the rule that said it. */
const ruleRows = (view) => (view.rules?.told ?? []).flatMap((r) => r.rows.map((l, i) => ({ id: `rule:${r.id}:${l.no ?? i}`, pane: "app", name: l.title, title: l.title, sub: r.name, why: l.fact || r.name, day: l.at, told: true, icon: l.kind, href: l.href ?? r.href ?? "#business", acts: [], rule: r.href ?? null })));
const moreRules = (view) => (view.rules?.told ?? []).filter((r) => r.total > r.rows.length);
const openApps = (view, st) => softwareOf(view).flatMap((s) => s.on ?? []).flatMap((a) => appRows(view, st, appOf(view, `app:${a.id}`)));
const openGaps = (view) => (view.seat?.map ? (view.gaps ?? []).map(jobRow) : view.missing ? missingRows(view.missing, { answers: view.answers ?? [], seat: view.seat ?? null }).map(gapRow) : []);
export function rowsOf(view, st) {
  if (st.folder.startsWith("app:")) { const a = appOf(view, st.folder); return a ? appRows(view, st, a) : []; }
  if (st.folder.startsWith("list:")) { const l = (view.lists ?? []).find((x) => `list:${x.name}` === st.folder); return l ? l.rows.map(listRow(l)) : []; }
  return st.folder === "open" ? [...openApps(view, st), ...ruleRows(view), ...openGaps(view)] : [];
}
const openRow = (view, st) => rowsOf(view, st).find((r) => r.id === st.open) ?? null;
/** How many things on Today are still to be looked at. */
const waits = (view, st) => openApps(view, st).filter((r) => !r.done).length + (view.rules?.told ?? []).reduce((t, r) => t + r.total, 0) + openGaps(view).length + (view.moreGaps ?? 0) + (view.needs?.total ?? 0);

/**
 * Whether nothing at all stands on the Today of somebody on their people: no job or quote, no list, no software of theirs that reminds, no page, work or word
 * of a rule given to them. They are then opened on Your business (assets/owner-app.js). Never the owner, and never before a file is in, when that is said here.
 */
export const nothingForThem = (view) => Boolean(view?.seat?.map && view.from) && !openGaps(view).length && !view.lists?.length && !view.later?.length && !softwareOf(view).some((s) => s.on?.length)
  && !view.work && !view.pages && !view.rules && !view.needs?.total;

function left(view, st, { cards, names }) {
  const on = (key) => st.folder === key;
  const main = [{ key: "open", name: "Today", n: waits(view, st) }];
  const own = (view.lists ?? []).map((l) => ({ key: `list:${l.name}`, name: l.name, n: l.left, mark: l.ai ? BY_AI : "" })).concat(softwareOf(view).flatMap((s) => s.on ?? []).map((a) => ({ key: `app:${a.id}`, name: a.name, n: a.needs }))), more = Object.keys(cards).filter((k) => cards[k]).map((k) => ({ key: k, name: names[k][0], n: names[k][1] }));
  const f = (list) => folders(list.map((x) => ({ ...x, on: on(x.key) })), "data-td-folder");
  const rest = own.slice(NAMED_AT_ONCE), softs = f(own.slice(0, NAMED_AT_ONCE)) + (rest.length ? `<details${rest.some((x) => on(x.key)) ? " open" : ""}><summary>${rest.length} more</summary>${f(rest)}</details>` : "");
  return `<header class="tp-h"><h1 class="td-hi">${esc(view.greeting)}</h1></header>${f(main)}<div class="td-folds">${own.length ? `<div class="td-own"><h2>${view.seat?.map ? "Your lists" : "Your software"}</h2>${softs}</div>` : ""}${more.length ? `<div class="td-own"><h2>This week</h2>${f(more)}</div>` : ""}</div>`;
}

const tag = (r) => (r.done ? `<span class="td-tag is-${r.done.state === "waiting" ? "wait" : "done"}">${esc(r.done.said)}</span>` : "");
const idOf = (i) => `td-r-${i}`;
const opener = (r, i, icon) => `<th scope="row"><button type="button" class="td-o" id="${idOf(i)}" data-td-row="${esc(r.id)}">${icon}<span>${esc(r.title)}${r.sub ? `<small>${esc(r.sub)}</small>` : ""}</span></button></th>`;
const head = (cols) => `<thead><tr>${cols.map((c) => `<th scope="col"${c[1] ? ` class="${c[1]}"` : ""}>${c[0]}</th>`).join("")}</tr></thead>`;

/** What is missing: its name, and what the sheet proves or when it was said. */
const gapsTable = (rows, st, from) => `<table class="td-tb is-list" data-td-missing>${head([["What it is"], ["What we know", "is-w"]])}<tbody>`
  + rows.map((r, i) => `<tr${r.id === st.open ? ' aria-current="true"' : ""} data-td-of="${esc(r.id)}">${opener(r, from + i, tile(r.icon))}<td class="is-w is-why">${esc(r.brief ?? r.says ?? "")}</td></tr>`).join("") + `</tbody></table>`;
/** The jobs and quotes of somebody on their people: what each is, a job past its own day marked so, and who it is for. */
const JOB = { job: "Job to finish", quote: "Quote waiting" };
const jobsTable = (rows, st, from, today) => `<table class="td-tb is-list">${head([["Name"], ["What it is", "is-s"], ["For", "is-w"]])}<tbody>`
  + rows.map((r, i) => `<tr${r.id === st.open ? ' aria-current="true"' : ""} data-td-of="${esc(r.id)}">${opener(r, from + i, kindTile(r.icon))}<td class="is-s"><span class="td-tag is-open">${JOB[r.kind]}${r.late ? ", late" : ""}</span></td><td class="is-w">${esc(cellSaid(r.cells[0], r.columns[0], today))}</td></tr>`).join("") + `</tbody></table>`;
/** A list of theirs, with its own columns: the first four, as Hubris shows them. */
function listTable(l, rows, st, today) {
  const cell = (c, v) => `<td class="${c.type === "words" ? "is-w" : "is-n"}">${esc(cellSaid(v, c, today))}</td>`;
  return `<table class="td-tb is-list">${head([["Name"], ...l.columns.map((c) => [esc(c.label), c.type === "words" ? "is-w" : "is-n"]), [`<span class="sr-only">Done</span>`, "is-s"]])}<tbody>`
    + rows.map((r, i) => `<tr${r.id === st.open ? ' aria-current="true"' : ""} data-td-of="${esc(r.id)}">${opener(r, i, kindTile(r.look))}${l.columns.map((c, j) => cell(c, r.cells[j])).join("")}<td class="is-s">${r.done ? tag(r) : r.fresh ? `<span class="td-tag is-wait">New</span>` : ""}</td></tr>`).join("") + `</tbody></table>`;
}
/** What needs somebody in one piece of software: what it is, why, and by when. */
function appTable(rows, st, today, named = false, from = 0) {
  return `<table class="td-tb is-list">${head([["Name"], ["Why it's here", "is-w"], ["Day", "is-n"]])}<tbody>` + rows.map((r, i) => `<tr${r.id === st.open ? ' aria-current="true"' : ""} data-td-of="${esc(r.id)}">${opener({ ...r, sub: named ? r.sub : "" }, from + i, tile(r.icon))}<td class="is-w is-why">${r.done ? tag(r) : esc(r.why)}</td><td class="is-n">${r.day ? dayShort(r.day, today) : ""}</td></tr>`).join("") + `</tbody></table>`;
}
/** What wasn't kept, each by the row it was pressed on, until they have read it or that row's press goes through: a later one that is kept doesn't cover it. */
const failedList = (st) => (st.failed?.length ? `<ul class="td-failed" aria-label="Not kept">${st.failed.map((f, i) => `<li data-td-failed="${esc(f.id ?? "")}"><p><b>${esc(f.name)}.</b> ${esc(f.say)}</p>${f.id ? `<button type="button" class="ws-btn" data-td-see="${i}">Go to it</button>` : ""}<button type="button" class="ws-btn" data-td-read="${i}">OK</button></li>`).join("")}</ul>` : "");
const none = (words, act = "") => `<div class="td-none"><p>${esc(words)}</p>${act}</div>`;

function middle(view, st, { cards, names, files, act = "", yes: card = "" }) {
  // on files older than this business ever leaves them, what is under it is how things stood then, and it says so first
  const old = view.stale ? `<div class="td-old" data-td-old><p><b>Your files stop on ${dayShort(view.stale.day, view.calendar)}, ${view.stale.days.toLocaleString("en-US")} days ago.</b> What you see here is how things stood that day.</p>${files}</div>` : "";
  const said = `<p class="td-said" role="status" aria-live="polite" data-td-said data-said data-yours-said></p>${failedList(st)}${old}`;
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
  // Today: what their software says, what their rules say, then what is missing, then what waits for a yes
  const apps = openApps(view, st), rules = ruleRows(view), before = apps.length + rules.length, gaps = openGaps(view), staff = Boolean(view.seat?.map), yes = view.needs?.total ? card : "", more = view.moreGaps ?? 0;
  const parts = [apps.length ? partHead(staff ? "Your software today" : "What your software says today") + appTable(apps, st, view.calendar, true) : "",
    rules.length ? partHead(staff ? "What the rules say" : "What your rules say") + appTable(rules, st, view.calendar, true, apps.length) + moreRules(view).map((r) => `<p class="td-foot">${(r.total - r.rows.length).toLocaleString("en-US")} more this week from ${r.href ? `<a href="${esc(r.href)}">${esc(r.name)}</a>` : esc(r.name)}</p>`).join("") : "",
    staff ? (gaps.length ? partHead("Jobs and quotes") + jobsTable(gaps, st, before, view.calendar) + (more ? `<p class="td-foot">${more.toLocaleString("en-US")} more come up as you finish these.</p>` : "") : "")
      : view.missing ? partHead("What's missing", `<a class="ws-btn" href="#built">Say one</a>`) + (gaps.length ? gapsTable(gaps, st, before) : none(NONE_YET)) : "",
    yes ? partHead("Waiting for your yes") + `<div class="td-card">${yes}</div>` : ""].filter(Boolean);
  if (!parts.length) return partHead("Today") + said + none(nothingOpen(view), act + files);
  return parts.map((p, i) => (i ? p : p.replace("</header>", () => `</header>${said}`))).join("") + (old ? "" : `<p class="td-foot">${esc(view.from ?? view.yours?.from ?? "")} ${files}</p>`);
}

export function todayParts(view, st, o) {
  const row = openRow(view, st), rows = rowsOf(view, st).length, blank = `<div class="td-none"><p>${rows ? "Press a row to open it." : "Nothing in this one yet."}</p></div>`;
  const by = (html) => drawn(html, view.ai_words);   // the words their own AI wrote, marked (lib/ai_gate.js)
  return { left: by(left(view, st, o)), middle: by(middle(view, st, o)), right: by(cards(o, st) || (!row && !rows) ? "" : row ? pane(row, st, { today: view.calendar, stale: view.stale ?? null, owner: Boolean(view.ai), wrote: (row.pane === "gap" && (view.answers ?? []).find((a) => a.gap === row.asked)) || null }) : blank), row };
}
const cards = (o, st) => Boolean(o.cards[st.folder]);
export function todayScreen(view, st, o) {
  const p = todayParts(view, st, o);
  return `<div class="td" data-state="${esc(view.state)}"${view.seat?.map ? " data-staff" : ""}>${threePart({ name: "today", left: p.left, middle: p.middle, right: p.right || " ", line: o.line ?? "", open: false })}</div>`;
}
/** Which row is open when nobody has chosen: the first, beside the list. On a phone the list is read first. */
export function settle(view, st, { phone = false } = {}) {
  const has = st.folder === "open" || (view.lists ?? []).some((l) => `list:${l.name}` === st.folder) || Boolean(appOf(view, st.folder)) || st.folder.startsWith("card:");
  if (!has) st.folder = "open";
  // the page the owner gave them, or the work, is what somebody on staff lands on: once, then where they go is theirs
  if (view.opens && !st.been) st.folder = view.opens;
  st.been = true;
  if (!openRow(view, st)) st.open = phone ? null : rowsOf(view, st)[0]?.id ?? null;
  return st;
}
export { listTile };
