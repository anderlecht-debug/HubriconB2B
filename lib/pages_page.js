/**
 * Pages, drawn (lib/pages.js works them out; docs/build/PAGES.md): a page on its own screen and first on Today, the same
 * page left open on a screen on the wall, the boxes it is made and changed with, and its place on Build. The parts are
 * drawn with lib/tool_page.js, so a chart on a page is the chart on the list. Strings in, a string out.
 *
 *   pageScreen(page, { href, wall })      a page opened; wall: the full-window view, no links and nothing to press
 *   todayCard(pages, { href })            the page given to this person, first on their Today
 *   builtCard(list, { href })             Built's "Pages"
 *   editScreen(inputs, params, ctx)       a page being made or changed, or which page a list goes on
 *   lookHtml(answer, { href })            { form, preview, say } as the browser puts them back after each change
 *   putOnHref(name)                       where "Put it on a page" goes, from a kept list's own screen
 *   pagesView(inputs, ctx)                { today, built }: what the app's first screens carry of all this
 */
import { BY_AI } from "./icons.js";
import { wordFor } from "./owner_words.js";
import { MAX_NAME, MAX_PAGES, MAX_PARTS, MAX_WORDS, KINDS, ROWS, listPages, pageAnswer, pageForm, todayPages } from "./pages.js";
import { needSaid } from "./onboarding_page.js";
import { barSvg, figure, pieSvg, pivotTable, shown } from "./tool_page.js";
import { propSaid } from "./tool.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const n = (x) => Number(x).toLocaleString("en-US");
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayShort = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const and = (xs) => xs.join(", ").replace(/, ([^,]*)$/, " and $1");

// ── the parts ──
function rowsHtml(p, { href, wall }) {
  if (!p.rows.length) return `<p class="ws-empty">Nothing on it today.</p>`;
  if (p.said) return `<div class="ws-scroll"><table class="ws-table"><tbody>${p.rows.map((r) => `<tr><th scope="row">${r.page && !wall ? `<a href="${esc(r.page)}">${esc(r.who)}</a>` : esc(r.who)}</th><td>${esc(r.says)}</td></tr>`).join("")}</tbody></table></div>`;
  const num = (c) => (c.type === "number" ? ' class="ws-num"' : "");
  return `<div class="ws-scroll"><table class="ws-table"><thead><tr>${p.columns.map((c) => `<th scope="col"${num(c)}>${esc(wordFor(p.of, c.property) ?? cap(propSaid(c.property)))}</th>`).join("")}</tr></thead><tbody>${p.rows.map((r) => `<tr>${r.values.map((v, i) => {
    const c = p.columns[i], cell = shown(v, c);
    return i === 0 ? `<th scope="row">${wall ? cell : `<a href="${esc(href({ tool: p.name, selected: r.key }))}">${cell}</a>`}</th>` : `<td${num(c)}>${cell}</td>`;
  }).join("")}</tr>`).join("")}</tbody></table></div>`;
}
const chartHtml = (b) => (b.block === "pie" ? pieSvg(b) : b.block === "bar" ? barSvg(b) : pivotTable(b, { rail: [], filter: {}, href: () => "#" }));
const EMPTY = { pie: "slices", bar: "bars", pivot: "groups" };

function partHtml(p, how) {
  const cls = `pg-part is-${p.as}${p.wide ? " is-full" : ""}`;
  if (p.as === "note") return `<section class="ws-card ${cls}"><div class="pg-b"><p class="pg-words">${esc(p.words)}</p></div></section>`;
  const count = p.rows?.length ? `<p class="ws-label ws-count" data-total="${p.total}">${p.total > p.rows.length ? `${n(p.rows.length)} of ${n(p.total)}` : n(p.total)}</p>` : "";
  const body = p.needs ? `<p class="ws-empty">${esc(how.staff ? "Nothing to show yet: it waits for a file." : needSaid(p.needs))}</p>`
    : p.figures ? `<div class="pg-figs">${p.figures.map((x) => `<div><p class="ws-label">${esc(x.label)}</p><p class="ws-figure-v">${esc(figure(x.value, x.unit))}</p></div>`).join("")}</div>`
      : p.chart ? (p.chart[EMPTY[p.chart.block]]?.length ? chartHtml(p.chart) : `<p class="ws-empty">Nothing on it today.</p>`)
        : rowsHtml(p, how);
  return `<section class="ws-card ${cls}"><header class="ws-card-h"><h2 class="pg-t">${how.wall ? esc(p.name) : `<a href="${esc(how.href({ tool: p.name }))}">${esc(p.name)}</a>`}${p.ai ? BY_AI : ""}</h2>${count}</header><div class="pg-b">${p.worked ? `<p class="by-ai-w" data-worked>${esc(p.worked)}</p>` : ""}${body}</div></section>`;
}

/** Parts as they fall into rows of the screen: a half with nothing beside it takes the whole of its row. */
function rowsOf(parts) {
  const rows = [];
  for (const p of parts) { const last = rows.at(-1); if (!p.wide && last?.length === 1 && !last[0].wide) last.push(p); else rows.push([p]); }
  return rows.map((r) => (r.length === 1 ? [{ ...r[0], wide: true }] : r));
}
/** How much of a wall's height each row asks for. */
function wallRows(parts) {
  const asks = (p) => (p.as === "note" ? 0.4 : p.needs ? 0.4 : p.figures ? 0.6 : p.chart ? 1.4 : 0.5 + 0.2 * Math.max(2, p.rows.length));
  return rowsOf(parts).map((r) => `minmax(0, ${Math.max(...r.map(asks)).toFixed(2)}fr)`).join(" ");
}

const said = `<p class="ow-said" role="status" aria-live="polite" data-pages-said></p>`;
const NOT_HERE = "That page isn't here any more, or it isn't one of yours.";
const from = (p) => (p.from ? `Files to ${dayShort(p.from)}` : "");
const grid = (p, how, style = "") => (p.parts.length ? `<div class="pg-g"${style}>${rowsOf(p.parts).flat().map((x) => partHtml(x, { ...how, staff: !p.may })).join("")}</div>` : `<p class="ws-empty">${esc(emptySaid(p))}</p>`);
/** An empty page: nothing was ever put on it, or what was is out of Build, or can't be worked out on the files as they are. */
function emptySaid(p) {
  const { gone = [], still = [] } = p;
  if (!gone.length && !still.length) return "Nothing on it to show. Change the page to put a list on it.";
  const why = [gone.length ? `${and(gone)} ${gone.length === 1 ? "was" : "were"} taken out of Build` : "", still.length ? `${and(still)} can't be worked out on your files as they are now` : ""].filter(Boolean).join(", and ");
  return `${why}, so this page shows nothing.${still.length ? ` Open ${still.length === 1 ? "it" : "them"} on Build to see why.` : ""}`;
}

export function pageScreen(p, { href, wall = false }) {
  if (wall) return `<section class="pg wall" data-wall aria-live="off"><header class="wall-h"><h1 class="wall-t">${esc(p?.name ?? "Nothing to show")}</h1><p class="wall-at">${p ? `<span>${esc(from(p))}</span>` : ""}<span data-wall-checked></span></p></header><p class="wall-lost" role="alert" data-wall-lost hidden></p>`
    + (p ? grid(p, { href, wall: true }, ` style="grid-template-rows: ${wallRows(p.parts)}"`) : `<p class="ws-empty">${esc(NOT_HERE)}</p>`)
    + `<p class="wall-out"><button type="button" class="ws-btn" data-wall-full>Fill the screen</button><a class="ws-btn" href="${esc(p ? href({ page: p.id }) : "#home")}" data-wall-close>Close</a></p></section>`;
  const back = (at, words) => `<p class="ow-note"><a href="${at}">${words}</a></p>`;
  if (!p) return `<section class="ob ob-built pg" data-room-body="business">${back("#home", "Back to Today")}<h1 class="ow-greeting">${esc(NOT_HERE)}</h1></section>`;
  return `<section class="ob ob-built pg" data-room-body="business">${p.may ? back("#built", "Back to Build") : back("#home", "Back to Today")}${said}<h1 class="ow-greeting">${esc(p.name)}</h1><p class="ow-line">${esc(from(p))}</p>`
    + `<div class="ws-actions pg-do"><a class="ws-btn ws-btn-1" href="${esc(href({ page: p.id, wall: 1 }))}">Leave it open on a screen</a>${p.may ? `<a class="ws-btn" href="${esc(href({ pages: p.id }))}">Change it</a><button type="button" class="ws-btn" data-page-off="${esc(p.id)}">Take it out</button>` : ""}<p class="ow-note">On a wall or a counter it fills the screen and checks itself every 5 minutes. It asks for your sign-in again after 12 hours.</p></div>`
    + (p.gone.length && p.parts.length ? `<p class="ow-note">${esc(`${and(p.gone)} ${p.gone.length === 1 ? "was" : "were"} taken out of Build, so nothing from ${p.gone.length === 1 ? "it" : "them"} shows here.`)}</p>` : "")
    + grid(p, { href }) + "</section>";
}

export function todayCard(pages, { href }) {
  if (!pages) return "";
  const { first: p, more } = pages;
  return `<section class="pg pg-today" data-today-page><header class="pg-h"><h2 class="pg-n"><a href="${esc(href({ page: p.id }))}">${esc(p.name)}</a></h2><p class="ow-note">${esc(from(p))}</p><a class="ws-btn" href="${esc(href({ page: p.id, wall: 1 }))}">Leave it open on a screen</a></header>${grid(p, { href })}`
    + (more.length ? `<p class="ow-note">Also yours: ${more.map((m) => `<a href="${esc(href({ page: m.id }))}">${esc(m.name)}</a>`).join(", ")}.</p>` : "") + "</section>";
}

export function builtCard({ live, off, lists }, { href }) {
  if (!live.length && !off.length && !lists) return "";
  const rows = live.map((p) => `<li><a href="${esc(href({ page: p.id }))}"><b>${esc(p.name)}</b></a> <span class="ow-note">${p.parts} ${p.parts === 1 ? "part" : "parts"}${p.for.length ? `, first on Today for ${esc(p.for.length > 3 ? `${p.for.length} people` : and(p.for))}` : ""}${p.gone ? `. ${p.gone === 1 ? "One part's list was" : `${p.gone} parts' lists were`} taken out` : ""}</span><a class="ws-btn" href="${esc(href({ pages: p.id }))}" aria-label="Change ${esc(p.name)}">Change it</a></li>`).join("");
  return `<section class="ws-card pg-built" aria-labelledby="pg-built-h"><header class="ws-card-h"><h2 class="ws-label" id="pg-built-h">Pages</h2>${live.length ? `<p class="ws-label ws-count">${live.length}</p>` : ""}</header>`
    + (rows ? `<ul class="pg-l">${rows}</ul>` : `<p class="pg-lead">Put several of your lists on one screen, give it to one of your people, or leave it open on the shop wall.</p>`)
    + (off.length ? `<ul class="pg-l pg-off">${off.map((p) => `<li><span>${esc(p.name)} <span class="ow-note">taken out</span></span><button type="button" class="ws-btn" data-page-back="${esc(p.id)}" aria-label="Put back ${esc(p.name)}">Put it back</button></li>`).join("")}</ul>` : "")
    + `<div class="ws-actions">${live.length < MAX_PAGES ? `<a class="ws-btn" href="${esc(href({ pages: 1 }))}">Make a page</a>` : `<p class="ow-note">${MAX_PAGES} pages, as many as Hubris keeps.</p>`}</div>${said}</section>`;
}

/** Where "Put it on a page" goes from a kept list. */
export const putOnHref = (name) => ({ pages: "pick", add: name });

// ── the boxes ──
const options = (pairs, v, blank = null) => (blank == null ? "" : `<option value="">${esc(blank)}</option>`) + pairs.map(([k, s]) => `<option value="${esc(k)}"${String(k) === String(v) ? " selected" : ""}>${esc(s)}</option>`).join("");
const select = (l, name, pairs, v, blank = null) => `<label class="ob-in"><span class="ob-in-l">${esc(l)}</span><select name="${name}">${options(pairs, v, blank)}</select></label>`;

function partRow(p, i, f) {
  const what = p.as === "note" ? "this note" : f.called?.[p.name] || p.name || "this part";
  let of;
  if (p.as === "note") of = `<label class="ob-in pg-wide"><span class="ob-in-l">What it says</span><input name="words" value="${esc(p.words)}" maxlength="${MAX_WORDS}" autocomplete="off" placeholder="Second shift starts at 3:00. Check press 4 first."></label>`;
  else {
    // a list taken out of Build stays named here, so the owner knows what was there
    const at = p.as === "chart" && p.list ? `${p.block}|${p.name}` : p.name, pairs = p.as === "chart" ? f.charts : f.lists.map((x) => [x, f.called?.[x] ?? x]);
    of = select(p.as === "chart" ? "Which chart" : "Of which list", "from", p.gone ? [[p.name, `${p.name} (taken out)`], ...pairs] : pairs, at, "Choose one");
  }
  return `<li class="sh-row" data-pg-row>${select("Show", "as", KINDS, p.as)}${of}${p.as === "rows" ? select("How many", "n", ROWS.map((x) => [x, `First ${x}`]), p.n) : ""}${select("Width", "width", [["half", "Half the page"], ["full", "The whole page"]], p.wide ? "full" : "half")}`
    + (p.gone ? `<p class="sh-as">${esc(p.name)} was taken out of Build, so this part shows nothing. Choose another list, or take this part off.</p>` : "")
    + `<div class="sh-end"><button type="button" class="ws-btn sh-mv" data-pg-up aria-label="Move ${esc(what)} earlier"${i ? "" : " disabled"}>↑</button><button type="button" class="ws-btn sh-mv" data-pg-down aria-label="Move ${esc(what)} later"${i < f.parts.length - 1 ? "" : " disabled"}>↓</button><button type="button" class="yr-gap-x" data-pg-less aria-label="Take off ${esc(what)}">Take off</button></div></li>`;
}

function formHtml(f) {
  const part = (title, line, body) => `<section class="ws-card sh-part"><header class="ws-card-h"><h2 class="ws-label">${esc(title)}</h2></header><div class="sh-b">${line ? `<p class="ob-why">${esc(line)}</p>` : ""}${body}</div></section>`;
  const hides = f.hidden.map((h) => `<p class="ob-why">${esc(h.none ? `${h.name}'s role opens none of this, so it won't show for them.` : `${h.name} won't see ${and(h.hidden)}: hidden for their role. Nothing on their page says so.`)}</p>`).join("");
  return part("What it is", "", `<label class="ob-in"><span class="ob-in-l">Call it</span><input name="name" value="${esc(f.name)}" maxlength="${MAX_NAME}" autocomplete="off" placeholder="Shop floor"></label>`)
    + part("What is on it", "", `<ul class="sh-rows" data-pg-rows>${f.parts.map((p, i) => partRow(p, i, f)).join("")}</ul>${f.parts.length < MAX_PARTS ? `<button type="button" class="ws-btn sh-add" data-pg-more>Add a part</button>` : `<p class="ob-why">${MAX_PARTS} parts, as many as a page holds.</p>`}`)
    + part("Who it is for", "The first thing they see on Today. Each of them sees only what their role allows.", `<div class="sh-ticks">${f.everyone.map((p) => `<label class="fs-tick"><input type="checkbox" data-pg-person value="${esc(p.id)}"${p.on ? " checked" : ""}> ${esc(p.me ? "Me" : p.name)}</label>`).join("")}</div>${f.everyone.length < 2 ? `<p class="ob-why">Add your people in Settings to give them a page.</p>` : ""}${hides}`)
    + `<div class="sh-save"><p class="ow-note" data-pg-undo hidden></p><p class="ow-note" role="status" aria-live="polite" data-sh-said></p><div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">${f.was ? "Keep these changes" : "Keep it"}</button><button type="button" class="ws-btn sh-see" data-pg-see>See it</button></div></div>`;
}
export const lookHtml = (r, { href }) => ({ ...(r.form ? { form: formHtml(r.form), preview: `<h2 class="pg-n">${esc(r.preview.name)}</h2>${grid(r.preview, { href })}` } : {}), ...(r.say ? { say: r.say } : {}) });

export function editScreen(inputs, { pages, add = null }, ctx) {
  const { href } = ctx, all = listPages(inputs, ctx.me);
  const page = (body) => `<section class="ob ob-built sh pg-edit" data-room-body="business"><p class="ow-note"><a href="#built">Back to Build</a></p>${body}</section>`;
  if (!all.lists) return page(`<h1 class="ow-greeting">Make a page</h1><p class="ow-line">A page puts your lists on one screen. Turn one on in Build first, or <a href="${esc(href({ shape: 1 }))}">build a tool</a>.</p>`);
  const pick = pages === "pick", id = pick && !all.live.length ? "1" : pages;
  if (pick && all.live.length) return page(`<h1 class="ow-greeting">Put ${esc(add ?? "it")} on a page</h1><p class="ow-line">Which page?</p><ul class="sh-kinds">${all.live.map((p) => `<li><a class="ws-card" href="${esc(href({ pages: p.id, add }))}"><b>${esc(p.name)}</b><span class="ws-num">${p.parts}</span></a></li>`).join("")}${all.live.length < MAX_PAGES ? `<li><a class="ws-card" href="${esc(href({ pages: 1, add }))}"><b>A new page</b></a></li>` : ""}</ul>`);
  if (id === "1" && all.live.length >= MAX_PAGES) return page(`<h1 class="ow-greeting">Make a page</h1><p class="ow-line">You have ${MAX_PAGES} pages, as many as Hubris keeps. Take one out first.</p>`);
  const it = pageForm(inputs, id, add);
  if (!it) return page(`<h1 class="ow-greeting">That page isn't here any more.</h1>`);
  const r = pageAnswer(inputs, { do: "look", id: it.id, seal: it.seal, form: it.form }, ctx), h = lookHtml(r, { href });
  return page(`<h1 class="ow-greeting">${it.id ? `Change ${esc(it.was)}` : "Make a page"}</h1><p class="ow-line">Put your lists together on one screen and see it as you go. Nothing is kept until you say so.</p>`
    + `<div class="sh-cols"><form class="sh-form" data-page-form${it.id ? ` data-id="${esc(it.id)}" data-seal="${esc(it.seal)}"` : ""} data-first="${esc(it.say ?? "")}">${h.form ?? ""}</form><div class="sh-preview pg" data-page-preview tabindex="-1">${h.preview ?? `<p class="ws-empty">${esc(r.say ?? "")}</p>`}</div></div>`);
}

/** Built's and Today's part of the app's first screens, drawn here so the browser needs none of this. */
export function pagesView(inputs, ctx, { built = true } = {}) {
  let today = "";
  // a page that can't be worked out never holds up the rest of Today
  try { today = todayCard(todayPages(inputs, ctx), ctx); } catch (e) { console.error(`pages: Today's page not drawn: ${e.message}`); }
  return { today, ...(built ? { built: builtCard(listPages(inputs, ctx.me), ctx) } : {}) };
}
