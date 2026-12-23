/**
 * A piece of software, working (docs/build/SOFTWARE.md): its screens at the left, the work in the middle, the one that is open at the right, in
 * the frame every screen shares (lib/three_part.js). The same drawing serves a draft being tried and the one that is on.
 *
 *   softwareScreen(inputs, spec, { ont, seat, today, view, app, draft, feed, people })   the whole screen, as a string
 *        view   { s, n, key, place, at, add, all }  what is open: a screen, a group that needs somebody, a thing, a day
 *        app    the kept software (lib/software.js), or null for a draft; draft: { made } where made-up rows stand in it
 *   viewOf(params), viewQuery(view)     the same, from and to an address
 *   changeCard(does), pasteCard(paste, spec)     what a change or a paste would do, before it is kept
 *
 * ont is the map as the person looking may see it, so a hidden figure is not here to be drawn. Each press is a button that carries what it
 * asks for (data-sw), sent as it is by assets/software.js. Pure: strings in, a string out.
 */
import { NOT_YOURS, needsOf, veil } from "./access.js";
import { outRow } from "./get_out.js";
import { glyph, tile } from "./icons.js";
import { appOf, between, cents, feedOf, hoursOf, MADE_RATE, runsOf, SAD, PAST, RUN_OUT, WELL, label, mayChange, mayWork, needing, placeOf, plus, stepsFrom, whenOf, workRows } from "./software.js";
import { ontologyOf } from "./ontology.js";
import { MARK } from "./software_card.js";
import { folders, panel, partHead, thingHead, threePart } from "./three_part.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n$ = (x) => Number(x).toLocaleString("en-US");
const money = (x) => `${x < 0 ? "-" : ""}$${Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(x) ? 0 : 2, maximumFractionDigits: 2 })}`;
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dow = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const day = (iso, today = "") => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}${today && iso.slice(0, 4) !== today.slice(0, 4) ? `, ${iso.slice(0, 4)}` : ""}`;
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const hrs = (h) => `${n$(Math.round(h * 10) / 10)} h`;

export const viewOf = (sp) => { const g = (k, re) => { const v = sp.get(k); return v && re.test(v) ? v : null; }; return { s: g("s", /^[a-z_]{1,20}$/), n: g("n", /^[a-z_]{1,20}$/), key: (sp.get("key") ?? "").slice(0, 300) || null, place: (sp.get("place") ?? "").slice(0, 300) || null, lane: (sp.get("lane") ?? "").slice(0, 200) || null, at: g("at", /^20\d\d-\d\d-\d\d$/), add: sp.get("add") === "1" }; };
export const viewQuery = (v) => Object.entries(v ?? {}).filter(([, x]) => x).map(([k, x]) => `${k}=${encodeURIComponent(x === true ? 1 : x)}`).join("&");

/** A press: what it asks of the server, carried on the button. */
const ask = (body) => ` data-sw="${esc(JSON.stringify(body))}"`;
/** A press that only opens something. */
const go = (view) => ` data-sw-go="${esc(viewQuery(view))}"`;
const val = (v, f, today) => (v == null || v === "" ? "" : f?.type === "date" ? day(v, today) : f?.type === "yes/no" ? (v ? "Yes" : "No") : f?.type === "number" ? (f.unit === "$" ? money(v) : `${n$(v)}${f.unit === "hours" ? " h" : f.unit && !["units", "count"].includes(f.unit) ? ` ${f.unit}` : ""}`) : String(v));

export function softwareScreen(inputs, spec, { ont, seat, today, view = {}, app = null, draft = null, feed = 0, said = "", hosted = false, me = null }) {
  const c = ctx(spec, ont, seat, today, view, draft, inputs?.setup?.entered?.[spec.of]), { rows } = c;
  c.me = me?.name ?? null;
  const groups = needing(spec, rows, today, ont).filter((g) => g.rows.length), screens = spec.screens.filter((s) => c.shows(s));
  const group = view.n ? groups.find((g) => g.id === view.n) : null, screen = group ? { id: "all", draws: "rows", name: group.name } : screens.find((s) => s.id === view.s) ?? screens[0];
  c.screen = screen; c.group = group;
  const open = view.key ? rows.find((r) => r.key === view.key) : null, place = view.place && c.place ? ont.get(c.place.id, view.place) : null;
  const first = open ?? (view.add || (view.place && c.place) ? null : (group ?? groups[0])?.rows[0] ?? rows.find((x) => !x.done) ?? rows[0] ?? null);
  // the one shown at the right is marked in the middle too, whether it was pressed or came up by itself
  if (first) c.view = { ...view, key: first.key };
  const left = partHead(app?.name ?? spec.name) + `<div class="sw-nav">` + folders(screens.map((s) => ({ key: viewQuery({ s: s.id }), name: s.name, on: !group && s.id === screen.id, n: s.id === "all" ? rows.length : null })), "data-sw-go")
    + (groups.length ? `<h3 class="sw-l">Needs somebody</h3>${folders(groups.map((g) => ({ key: viewQuery({ n: g.id }), name: g.name, n: g.rows.length, on: group?.id === g.id })), "data-sw-go")}` : "") + "</div>"
    + (draft ? asksBox(draft.spec) : "") + (c.owns ? changeBox(spec, app, draft) : "");
  const add = c.works && rows.length && !(c.empty) ? `<button type="button" class="ws-btn ws-btn-1"${go({ ...keep(view), add: true })}>Add ${an(spec.one)}</button>` : "";
  const middle = c.empty ? firstRows(c, app) : partHead(screen.name, turner(c) + (feed && c.owns ? `<button type="button" class="ws-btn"${ask({ do: "feed" })}>Bring in ${n$(feed)} new</button>` : "") + add) + (DRAW[screen.draws] ?? DRAW.rows)(c);
  // on a desk something is always open: the one pressed, else the first that needs somebody
  const right = c.empty ? "" : view.add ? addForm(c) : place ? placePanel(c, place) : first ? thing(c, first) : c.works ? addForm(c) : "";
  // inside the Build screen the left side is the talk, so the screens stand across the top of this one
  if (hosted) return threePart({ name: "software", middle: `<nav class="sw-tabs" aria-label="Screens">${[...screens.map((x) => ({ q: { s: x.id }, name: x.name, on: !group && x.id === screen.id })), ...groups.map((g) => ({ q: { n: g.id }, name: g.name, n: g.rows.length, on: group?.id === g.id }))].map((x) => `<button type="button"${go(x.q)}${x.on ? ' aria-current="true"' : ""}>${esc(x.name)}${x.n ? ` <b>${n$(x.n)}</b>` : ""}</button>`).join("")}</nav>${middle}`, right, open: Boolean(open || view.add || place) });
  const made = !draft ? "" : `${tryLine(draft.made, spec)}<span class="tp-acts">${ON_BUTTON}</span>`;
  return `<section class="ob" data-room-body="business"><div class="sw" data-software="${esc(app?.id ?? "")}" data-view="${esc(viewQuery(view))}"${draft ? " data-sw-draft" : ""}>`
    + threePart({ name: "software", left, middle, right, line: made, open: Boolean(open || view.add || place) })
    + `<div class="sw-said" role="status" aria-live="polite" data-sw-said>${said ? esc(said) : ""}</div></div></section>`;
}
/** What stands above a draft: whether its rows are made up, and the press that turns it on. */
export const tryLine = (made, spec) => `<p class="sw-try"><b>${made ? `These ${esc(spec.many)}${spec.money && spec.figures.hour_usd == null ? ` and the ${money(MADE_RATE)} an hour` : ""} are made up, to try it with.` : "You're trying it."}</b> ${made ? "They go when you turn it on." : "Nothing is kept until you turn it on."}</p>`;
export const ON_BUTTON = '<button type="button" class="ws-btn ws-btn-1" data-sw-on>Turn it on</button>';
const shut = (words) => `<section class="ob" data-room-body="business"><p class="ws-empty">${esc(words)}</p></section>`;
/** One that is on, drawn for whoever is asking, or one line saying why it isn't there. */
export function softwarePage(inputs, { id, view = {} }, { seat, today, said = "", me = null, hosted = false }) {
  const app = appOf(inputs?.setup, id), ont = veil(ontologyOf(inputs), seat);
  if (!app) return shut("That software isn't on. If it was taken out, it can be put back from Build.");
  if (!Object.hasOwn(ont.kinds, app.spec.of) || ont.hides?.(app.spec.of)) return shut(NOT_YOURS);
  return softwareScreen(inputs, app.spec, { ont, seat, today, view, app, said, me, hosted, feed: mayChange(seat) ? feedOf(app.spec, inputs, today).length : 0 });
}
/** A draft being tried (lib/software.js tryDraft). */
export function draftPage(tried, spec, { seat, today, view = {}, said = "", hosted = false, me = null }) {
  return softwareScreen(tried.inputs, tried.app.spec, { ont: veil(ontologyOf(tried.inputs), seat), seat, today, view, app: tried.app, draft: { made: tried.made, spec }, said, hosted, me });
}
const an = (w) => `${/^[aeiou]/i.test(w) && !/^(?:uni|use|one)/i.test(w) ? "an" : "a"} ${esc(w)}`;
const keep = (v) => ({ s: v.s, n: v.n, at: v.at, lane: v.lane });

function ctx(spec, ont, seat, today, view, draft, kept) {
  const def = ont.kinds[spec.of], r = spec.has, hides = (p) => Boolean(p && (ont.hides?.(spec.of, p) || needsOf(spec.of, p, ont).some((n) => !seat[n]))), rows = workRows(spec, ont, { today }), place = placeOf(spec);
  const props = spec.kinds[0].def.order.concat(Object.keys(def.fields)).filter((p, i, a) => a.indexOf(p) === i && Object.hasOwn(def.fields, p) && p !== def.keyProp && !spec.hide?.includes(p) && !hides(p));
  const needs = { lanes: () => !hides(r.lane), made: () => ![r.price, r.hours, r.bills].some(hides), board: () => !hides(r.state), calendar: (s) => !hides(s.by) };
  const lanes = place ? ont.things(place.id).map((x) => x._title) : [...new Set([...(spec.people ?? []), ...rows.map((x) => x.x[r.lane])].filter(Boolean))].sort();
  const log = new Map((ont.things(spec.of).length ? kept ?? [] : []).map((x) => [String(x?.[def.keyProp] ?? "").trim().toLowerCase(), Array.isArray(x.log) ? x.log : []]));
  return { spec, ont, seat, today, view, draft, log, def, r, rows, place, props, hides, lanes, owns: mayChange(seat), works: mayWork(spec, seat), empty: !rows.length && !draft?.made, shows: (s) => (needs[s.draws]?.(s) ?? true) && !(s.draws === "places" && !place),
    name: (p) => label(p, spec), set: (x, values, more = {}) => ask({ do: "set", of: spec.of, key: x.key, values, was: Object.fromEntries(Object.keys(values).map((p) => [p, x.x[p] ?? null])), ...more }) };
}

// ── small parts ──
/** Colours from the design system: a step keeps its own, done is green and trouble is red; each machine has one of its own. */
const MID = ["blue", "violet", "teal", "navy", "indigo"], LANE = ["navy", "teal", "violet", "orange", "cerulean", "rose", "indigo", "lime"];
const colour = (spec, s) => {
  if (s === RUN_OUT || s === PAST || spec.bad.includes(s)) return " k-red";
  if (spec.done.includes(s)) return ` k-${/^let go$/i.test(s) ? "slate" : SAD.test(s) ? "red" : "green"}`;
  const mid = (spec.kinds[0].def.properties[spec.has.state]?.choices ?? []).filter((x, i) => i && !spec.done.includes(x) && !spec.bad.includes(x)), at = mid.indexOf(s);
  return ` k-${at >= 0 ? MID[at % MID.length] : s == null ? "slate" : WELL.test(s) ? "green" : "cerulean"}`;
};
/** The colour of what matters most about it: gone by, soon, else its step. */
const toneOf = (c, x) => (x.tone && !(c.hides(whenOf(c.spec)) && !x.late) ? ` k-${x.tone}` : c.r.state && !c.hides(c.r.state) ? colour(c.spec, x.stands) : " k-slate");
const tellsOf = (c, x) => (x.tells ? `<span class="sw-tells${toneOf(c, x)}">${esc(x.tells)}</span>` : "");
const laneColour = (c, l) => ` k-${LANE[Math.max(0, c.lanes.indexOf(l)) % LANE.length]}`;
const stateTag = (spec, s) => (s ? `<span class="sw-tag${colour(spec, s)}">${esc(s)}</span>` : "");
const LATE = '<span class="sw-tag is-bad">Late</span>';
/** What a card says under its name: who it is for, then what it is, then its day. */
function under(c, x, { without = [] } = {}) {
  const { r } = c, told = x.tells ? [r.due, r.expires, r.next, r.back, ...(c.spec.sort === "DROP" || c.spec.sort === "VISIT" ? [r.day] : []), ...(c.spec.sort === "QUOTE" ? [r.asked, r.sent] : [])] : [], take = [x.loose ? r.lane : null, c.spec.sort === "STOP" ? r.place : null, r.customer, r.supplier, r.item, r.what, r.holder, r.why, r.who, whenOf(c.spec), c.spec.sort === "QUOTE" ? r.price : null, c.spec.sort === "QUOTE" ? r.asked : null].filter((p) => p && !told.includes(p) && !without.includes(p) && c.props.includes(p) && x.x[p]);
  return take.slice(0, 2).map((p) => `<span>${c.def.fields[p].type === "date" ? `${esc(c.name(p))} ` : ""}${esc(val(x.x[p], c.def.fields[p], c.today))}</span>`).join("") + tellsOf(c, x);
}
function card(c, x, { hours = null, without = [], step = false, starts = null } = {}) {
  const next = step && c.works && c.r.state ? stepsFrom(c.spec, x.state).next : null;
  return `<li class="sw-card${x.key === c.view.key ? " is-open" : ""}${c.spec.done.includes(x.state) ? " is-done" : ""}${toneOf(c, x)}" data-key="${esc(x.key)}"${c.works ? ' draggable="true"' : ""}><button type="button" class="sw-open" id="sw-${esc(x.key)}"${go({ ...keep(c.view), key: x.key })}><b>${esc(x.title)}</b>${under(c, x, { without })}</button>`
    + (hours != null || (x.late && !x.tells) || starts ? `<p>${hours != null || starts ? `<i>${[hours != null ? hrs(hours) : "", starts ? `starts ${WEEK[dow(starts)]} ${+starts.slice(8, 10)}` : ""].filter(Boolean).join("<br>")}</i>` : ""}${x.late && !x.tells ? LATE : ""}</p>` : "")
    + (next ? `<button type="button" class="sw-next"${c.set(x, { [c.r.state]: next })}>${esc(next)}</button>` : "") + "</li>";
}
/** The week a plan opens on: the first from this one with work still ahead in it, else this one, or the one coming on a day nothing runs. */
function weekOf(c) {
  if (c.view.at) return monday(c.view.at);
  const ahead = c.rows.filter((x) => !x.done).flatMap((x) => x.days.map((d) => d.day)).filter((d) => d >= c.today).sort()[0], runs = runsOf(c.spec);
  if (ahead && between(c.today, ahead) <= 56) return monday(ahead);
  let d = c.today; for (let i = 0; i < 7 && !runs(d); i++) d = plus(d, 1);
  return monday(d);
}
const monday = (iso) => plus(iso, -((dow(iso) + 6) % 7));
/** The day a run opens on: today, or where nothing is left to do today, the next day with something down. */
function runDay(c) {
  if (c.view.at) return c.view.at;
  const left = c.rows.filter((x) => x.x[c.r.day] && (!x.done || x.x[c.r.day] === c.today)).map((x) => x.x[c.r.day]).sort();
  return !left.length || left[0] <= c.today ? c.today : left[0];
}
function turner(c) {
  const s = c.screen, start = s.draws === "lanes" ? weekOf(c) : s.draws === "run" ? runDay(c) : c.view.at ?? c.today;
  if (!["lanes", "calendar", "run"].includes(s.draws)) return "";
  const step = s.draws === "run" ? 1 : s.span === "month" ? (s.draws === "lanes" ? 28 : null) : 7, month = (n) => { const d = new Date(Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 10); };
  const name = s.draws === "run" ? `${WEEK[dow(start)]} ${day(start, c.today)}` : step == null ? `${MONTH[+start.slice(5, 7) - 1]} ${start.slice(0, 4)}` : `${day(monday(start))} to ${day(plus(monday(start), step - 1), c.today)}`;
  const to = (at, words, aria) => `<button type="button" class="ws-btn"${go({ ...keep(c.view), at })} aria-label="${aria}">${words}</button>`;
  return `<span class="sw-turn"><b>${name}</b>${to(step == null ? month(-1) : plus(start, -step), "&larr;", "Earlier")}${to(null, "Today", "Today")}${to(step == null ? month(1) : plus(start, step), "&rarr;", "Later")}</span>`;
}
/** A few, and one press that shows every one. */
const FEW = 6, IN_COLUMN = 12;
const seeAll = (c, n) => `<p class="sw-more"><button type="button" class="ws-btn"${go({ s: "all" })}>See all ${n$(n)}</button></p>`;
const tray = (c, xs, title, drop) => (xs.length ? `<section class="sw-tray"${drop ? ` data-drop="${esc(JSON.stringify(drop))}"` : ""}><h3>${esc(title)} <b>${n$(xs.length)}</b></h3><ul>${xs.slice(0, FEW).map((x) => card(c, x, { hours: c.r.lane && c.r.hours ? x.x[c.r.hours] : null })).join("")}</ul>${xs.length > FEW ? seeAll(c, xs.length) : ""}</section>` : "");

/** What somebody at the machine opens on a phone: their machine, what is on it now, one press, and what comes after. */
function floorNow(c) {
  const { r, rows, spec, ont, today } = c, low = (s) => String(s ?? "").trim().toLowerCase(), me = low(c.me), runs = (l) => { const by = low(c.place ? ont.get(c.place.id, l)?.run_by : l); return Boolean(me && by && (by === me || by === me.split(" ")[0])); };
  const open = rows.filter((x) => !x.done && x.x[r.lane] && x.days.length).sort((a, b) => a.days[0].day.localeCompare(b.days[0].day));
  const mine = c.lanes.find((l) => l === c.view.lane) ?? c.lanes.find(runs) ?? c.lanes.find((l) => open.some((x) => x.x[r.lane] === l)) ?? c.lanes[0];
  if (!mine) return "";
  const line = open.filter((x) => x.x[r.lane] === mine), first = c.def.choices?.[r.state]?.[0], now = line.find((x) => r.state && x.state !== first) ?? line[0], then = line.filter((x) => x !== now), next = now && r.state && c.works ? stepsFrom(spec, now.state).next : null;
  const when = (d) => (d <= today ? "Today" : d === plus(today, 1) ? "Tomorrow" : `${WEEK[dow(d)]} ${day(d)}`), row = (x) => `<li><button type="button" class="sw-open"${go({ ...keep(c.view), key: x.key })}><b>${esc(x.title)}</b><span>${[when(x.days[0].day), x.x[r.customer] && c.props.includes(r.customer) ? x.x[r.customer] : ""].filter(Boolean).map(esc).join(", ")}</span></button>${x.late ? LATE : ""}</li>`;
  return `<section class="sw-floor${laneColour(c, mine)}" aria-label="What is on now">${c.lanes.length > 1 ? `<div class="sw-mine" role="group" aria-label="${esc(cap(c.place?.many ?? c.name(r.lane)))}">${c.lanes.map((l) => `<button type="button" class="ws-btn" aria-pressed="${l === mine}"${go({ ...keep(c.view), lane: l })}>${esc(l)}</button>`).join("")}</div>` : `<h2>${esc(mine)}</h2>`}`
    + (now ? `<div class="sw-on${colour(spec, now.state)}"><button type="button" class="sw-open" id="sw-now-${esc(now.key)}"${go({ ...keep(c.view), key: now.key })}><span>${esc(now.state ?? "")}${now.state === first ? `, ${esc(now.days[0].day <= plus(today, 1) ? when(now.days[0].day).toLowerCase() : when(now.days[0].day))}` : ""}</span><b>${esc(now.title)}</b>${under(c, now)}${r.hours && !c.hides(r.hours) && now.x[r.hours] != null ? `<span>${hrs(now.x[r.hours])}</span>` : ""}</button>${now.late ? LATE : ""}${next ? `<button type="button" class="ws-btn ws-btn-1 sw-big"${c.set(now, { [r.state]: next })}>${esc(next)}</button>` : ""}</div>` : `<p class="ws-empty">Nothing is on ${esc(mine)}.</p>`)
    + (((n) => (n ? `<p class="ws-empty"><button type="button" class="ws-btn"${go({ n: "no_place" })}>${n$(n)} not planned yet</button></p>` : ""))(rows.filter((x) => x.loose).length))
    + (then.length ? `<h3 class="sw-l">Then</h3><ul class="sw-then">${then.slice(0, 6).map(row).join("")}</ul>` : "") + `<p class="sw-all"><button type="button" class="ws-btn" data-sw-week aria-expanded="false">The whole week</button></p></section>`;
}
// ── the screens ──
const DRAW = {
  lanes(c) {
    const { r, rows, today, spec } = c, month = c.screen.span === "month", from = weekOf(c), open = rows.filter((x) => !x.done);
    const all = Array.from({ length: month ? 28 : 7 }, (_, i) => plus(from, i)), busy = new Set(open.flatMap((x) => x.days.map((d) => d.day))), runs = runsOf(spec), days = all.filter((d) => runs(d) || busy.has(d));
    const cols = month ? [0, 1, 2, 3].map((w) => all.slice(w * 7, w * 7 + 7)) : days.map((d) => [d]);
    const waits = open.filter((x) => x.loose), past = rows.filter((x) => x.x[r.lane] && x.x[r.day]);
    const timed = r.hours && !c.hides(r.hours);
    const lanes = [...c.lanes, ...new Set(past.map((x) => x.x[r.lane]).filter((l) => !c.lanes.some((y) => y === l)))];
    const head = `<div class="sw-lh" role="row"><span role="columnheader">${esc(cap(c.place?.one ?? c.name(r.lane)))}</span>${cols.map((ds) => `<span role="columnheader"${ds.includes(today) ? ' class="is-today"' : ""}>${month ? `${day(ds[0])}` : `${WEEK[dow(ds[0])]} ${+ds[0].slice(8, 10)}`}</span>`).join("")}</div>`;
    const body = lanes.map((l) => {
      const mine = past.filter((x) => x.x[r.lane] === l), a_day = hoursOf(spec, c.ont, l), by = c.place ? c.ont.get(c.place.id, l)?.run_by : null;
      const cells = cols.map((ds) => {
        const here = mine.map((x) => ({ x, h: x.days.filter((d) => ds.includes(d.day)).reduce((t, d) => t + d.hours, 0), put: ds.includes(x.put ?? x.days[0]?.day), on: x.days.some((d) => ds.includes(d.day)) })).filter((o) => o.on || o.put);
        const load = here.filter((o) => !o.x.done).reduce((t, o) => t + o.h, 0), can = a_day * (month ? ds.filter(runs).length : 1), over = month ? 0 : here.filter((o) => o.put && !o.x.done).reduce((t, o) => t + (o.x.pushed ?? 0), 0), when = month ? (ds.includes(today) ? today : ds.find(runs) ?? ds[0]) : ds[0];
        const bar = timed && load ? `<div class="sw-load${over ? " is-over" : ""}" title="${hrs(load)} of ${hrs(can)}"><i style="width:${Math.min(100, Math.round((load / can) * 100))}%"></i><span>${over ? `Full, ${hrs(over)} pushed on` : `${hrs(load)} of ${hrs(can)}`}</span></div>` : "";
        return `<div role="cell" class="sw-cell${ds.includes(today) ? " is-today" : ""}${here.length ? "" : " is-empty"}" data-day="${month ? `Week of ${day(ds[0])}` : `${WEEK[dow(ds[0])]} ${day(ds[0])}`}"${c.works ? ` data-drop="${esc(JSON.stringify({ [r.lane]: l, [r.day]: when }))}"` : ""}>${bar}<ul>${here.map((o) => (o.put ? card(c, o.x, { hours: timed ? o.x.x[r.hours] ?? null : null, starts: o.x.days[0] && o.x.days[0].day > (o.x.put ?? o.x.days[0].day) ? o.x.days[0].day : null }) : `<li class="sw-goes${toneOf(c, o.x)}"><button type="button" class="sw-open"${go({ ...keep(c.view), key: o.x.key })}>${esc(o.x.title)}<span>${timed && o.h ? hrs(o.h) : ""}</span></button></li>`)).join("")}</ul></div>`;
      }).join("");
      return `<div class="sw-lane${laneColour(c, l)}" role="row"><div class="sw-ln" role="rowheader">${c.place ? `<button type="button"${go({ ...keep(c.view), place: l })}>${esc(l)}</button>` : `<b>${esc(l)}</b>`}${by ? `<span>${esc(by)}</span>` : ""}</div>${cells}</div>`;
    }).join("");
    const none = lanes.length ? "" : `<p class="ws-empty">${c.place ? `Add your ${esc(c.place.many)} and lay the ${esc(spec.many)} on them.` : `Put a name on ${an(spec.one)} and it shows here.`}</p>${c.place && c.owns ? placeAdd(c) : ""}`;
    return floorNow(c) + `<div class="sw-week">` + tray(c, waits, "Not planned yet", null) + (lanes.length ? `<div class="sw-lanes${month ? " is-month" : ""}" role="table" aria-label="${esc(spec.name)}" style="--cols:${cols.length}">${head}${body}</div>` : none) + "</div>";
  },
  board(c) {
    const { r, rows, spec } = c, steps = spec.kinds[0].def.properties[r.state].choices, over = [RUN_OUT, PAST].filter((s) => rows.some((x) => x.stands === s)), extra = [...new Set(rows.map((x) => x.stands).filter((s) => s && !steps.includes(s) && !over.includes(s)))], none = rows.filter((x) => !x.stands);
    const col = (name, xs, drop) => `<section class="sw-col${name ? colour(spec, name) : ""}${xs.length ? "" : " is-empty"}"${drop && c.works ? ` data-drop="${esc(JSON.stringify({ [r.state]: name }))}"` : ""}><h3>${esc(name ?? "No step yet")} <b>${n$(xs.length)}</b></h3><ul>${xs.slice(0, IN_COLUMN).map((x) => card(c, x, { step: true })).join("")}</ul>${xs.length > IN_COLUMN ? seeAll(c, xs.length) : ""}</section>`;
    const sorted = (s) => { const w = whenOf(spec), xs = rows.filter((x) => x.stands === s), first = (x) => (x.tone === "red" ? 0 : x.tone ? 1 : 2); return w ? xs.sort((a, b) => first(a) - first(b) || (a.x[w] ?? "9").localeCompare(b.x[w] ?? "9")) : xs; };
    return `<div class="sw-board" tabindex="0" role="region" aria-label="${esc(cap(spec.many))} by step">${none.length ? col(null, none, false) : ""}${[...over, ...steps, ...extra].map((s) => col(s, sorted(s), steps.includes(s))).join("")}</div>`;
  },
  calendar(c) {
    const { rows, today } = c, by = c.screen.by, at = c.view.at ?? today, week = c.screen.span === "week", first = week ? monday(at) : `${at.slice(0, 7)}-01`, from = monday(first);
    const last = week ? plus(from, 6) : (() => { const d = new Date(Date.UTC(+at.slice(0, 4), +at.slice(5, 7), 0)).toISOString().slice(0, 10); return plus(monday(d), 6); })(), days = Array.from({ length: between(from, last) + 1 }, (_, i) => plus(from, i));
    const on = (d) => rows.filter((x) => x.x[by] === d), waits = rows.filter((x) => !x.x[by] && !x.done);
    return tray(c, waits, `No ${c.name(by).toLowerCase()} yet`, c.works ? { [by]: null } : null) + `<div class="sw-cal${week ? " is-week" : ""}"><div class="sw-ch" aria-hidden="true">${[1, 2, 3, 4, 5, 6, 0].map((i) => `<span>${WEEK[i]}</span>`).join("")}</div><div class="sw-cd">`
      + days.map((d) => { const xs = on(d); return `<div class="sw-day${d === today ? " is-today" : ""}${week || d.slice(0, 7) === at.slice(0, 7) ? "" : " is-out"}${xs.length ? "" : " is-empty"}"${c.works ? ` data-drop="${esc(JSON.stringify({ [by]: d }))}"` : ""}><h3><span>${WEEK[dow(d)]} ${MONTH[+d.slice(5, 7) - 1]} </span>${+d.slice(8, 10)}</h3><ul>${xs.slice(0, week ? 30 : 5).map((x) => card(c, x, { without: [by] })).join("")}</ul>${xs.length > 5 && !week ? `<p class="sw-more">${xs.length - 5} more</p>` : ""}</div>`; }).join("") + "</div></div>";
  },
  run(c) {
    const { r, rows, spec, today } = c, at = runDay(c), on = rows.filter((x) => x.x[r.day] === at || (at === today && !x.done && x.x[r.day] && x.x[r.day] < today)), waits = rows.filter((x) => !x.x[r.day] && !x.done);
    const whos = r.who ? [...new Set(on.map((x) => x.x[r.who] ?? ""))].sort() : [""];
    const stop = (x) => { const next = c.works ? stepsFrom(spec, x.state).next : null; return `<li class="sw-stop${x.done ? " is-done" : ""}" data-key="${esc(x.key)}"><button type="button" class="sw-open" id="sw-${esc(x.key)}"${go({ ...keep(c.view), key: x.key })}><b>${esc(x.x[r.customer] ?? x.title)}</b>${x.x[r.customer] ? `<span>${esc(x.title)}</span>` : ""}</button>${stateTag(spec, x.stands)}${tellsOf(c, x)}${x.done && r.sign && x.x[r.sign] ? `<span class="sw-by">Signed by ${esc(x.x[r.sign])}</span>` : ""}${next ? `<button type="button" class="ws-btn"${spec.done.includes(next) && r.sign ? go({ ...keep(c.view), key: x.key }) : c.set(x, { [r.state]: next })}>${esc(next)}</button>` : ""}</li>`; };
    return tray(c, waits, `No ${c.name(r.day).toLowerCase()} yet`, null) + (on.length ? whos.map((w) => `<section class="sw-run">${r.who ? `<h3>${esc(w || "Nobody yet")}</h3>` : ""}<ul>${on.filter((x) => !r.who || (x.x[r.who] ?? "") === w).sort((a, b) => a.done - b.done).map(stop).join("")}</ul></section>`).join("") : `<p class="ws-empty">Nothing is down for this day.</p>`);
  },
  made(c) {
    const { r, rows, spec } = c, known = rows.filter((x) => x.money?.made != null).sort((a, b) => a.money.made - b.money.made), left = rows.filter((x) => x.money && x.money.made == null), most = Math.max(1, ...known.map((x) => Math.abs(x.money.made))), who = rows.some((x) => x.x[r.customer]);
    const line = (x) => `<tr class="${x.key === c.view.key ? "is-open" : ""}"><th scope="row"><button type="button" class="sw-open" id="sw-${esc(x.key)}"${go({ ...keep(c.view), key: x.key })}>${esc(x.title)}</button></th>${who ? `<td>${esc(x.x[r.customer] ?? "")}</td>` : ""}`;
    const table = known.length ? `<table class="sw-t"><thead><tr><th scope="col">${esc(cap(spec.one))}</th>${who ? `<th scope="col">Customer</th>` : ""}<th scope="col" class="n">Price</th><th scope="col" class="n">Hours</th><th scope="col" class="n">Materials</th><th scope="col" class="n">Made</th><th scope="col"><span class="sr">How much</span></th></tr></thead><tbody>${known.map((x) => `${line(x)}<td class="n">${money(x.money.price)}</td><td class="n">${n$(x.money.hours)} at ${money(x.money.rate)}</td><td class="n">${money(x.money.bills)}</td><td class="n"><b${x.money.made < 0 ? ' class="is-neg"' : ""}>${money(x.money.made)}</b></td><td class="sw-bar"><i class="${x.money.made < 0 ? "is-neg" : ""}" style="width:${Math.max(2, Math.round((Math.abs(x.money.made) / most) * 100))}%"></i></td></tr>`).join("")}</tbody></table>` : "";
    // what an hour costs is asked once, where it is needed
    const rate = spec.figures.hour_usd == null && c.owns && !c.draft ? `<form class="sw-addplace" data-sw-rate><label for="sw-rate">What does an hour in your shop cost you, wages and building together? ($)</label><input id="sw-rate" name="rate" inputmode="decimal" autocomplete="off"><button class="ws-btn ws-btn-1">Use it</button></form>` : "";
    return rate + table + (left.length ? `<h3 class="sw-l">Not worked out yet</h3><table class="sw-t"><tbody>${left.map((x) => `${line(x)}<td>Needs ${esc(x.money.missing.join(", ").replace(/, ([^,]+)$/, " and $1"))}</td></tr>`).join("")}</tbody></table>` : "");
  },
  why(c) {
    const { r, rows, spec } = c, split = (p) => { const by = new Map(); for (const x of rows) { const k = x.x[p] ? String(x.x[p]).trim() : "Not written down", f = k.toLowerCase(), o = by.get(f) ?? { name: k, n: 0, h: 0 }; o.n++; o.h += Number(x.x[r.long]) || 0; by.set(f, o); } return [...by.values()].sort((a, b) => b.h - a.h || b.n - a.n).slice(0, 12); };
    const bars = (title, xs) => { const timed = xs.some((x) => x.h), most = Math.max(1, ...xs.map((x) => (timed ? x.h : x.n))); return `<section class="sw-why"><h3>${esc(title)}</h3><ul>${xs.map((x) => `<li><span>${esc(x.name)}</span><i><i style="width:${Math.round(((timed ? x.h : x.n) / most) * 100)}%"></i></i><b>${timed ? hrs(x.h) : ""}</b><em>${n$(x.n)} ${x.n === 1 ? esc(spec.one) : esc(spec.many)}</em></li>`).join("")}</ul></section>`; };
    return bars("Why", split(r.why)) + (r.place ? bars(`Which ${c.place?.one ?? c.name(r.place).toLowerCase()}`, split(r.place)) : "");
  },
  places(c) {
    const { place, ont, rows, r } = c, props = Object.keys(ont.kinds[place.id].fields).filter((p) => !ont.hides?.(place.id, p) && p !== ont.kinds[place.id].keyProp).slice(0, 5), xs = ont.things(place.id);
    return `<table class="sw-t"><thead><tr><th scope="col">${esc(cap(place.one))}</th>${props.map((p) => `<th scope="col">${esc(cap(p.replace(/_/g, " ")))}</th>`).join("")}<th scope="col" class="n">${esc(cap(c.spec.many))} on it</th></tr></thead><tbody>${xs.map((x) => `<tr${x._key === c.view.place ? ' class="is-open"' : ""}><th scope="row"><button type="button" class="sw-open"${go({ s: "places", place: x._key })}>${esc(x._title)}</button></th>${props.map((p) => `<td>${esc(val(x[p], ont.kinds[place.id].fields[p], c.today))}</td>`).join("")}<td class="n">${n$(rows.filter((y) => !y.done && y.x[r.place] === x._title).length)}</td></tr>`).join("")}</tbody></table>${c.owns ? placeAdd(c) : ""}`;
  },
  rows(c) {
    const { spec, def, r, today } = c, xs = c.group ? c.group.rows : c.rows, first = [r.state, r.customer, r.supplier, r.lane, r.holder, r.what, r.item, whenOf(spec), r.who, r.day], props = [...new Set([...first.filter((p) => p && c.props.includes(p)), ...c.props])].filter((p) => p !== r.notes && xs.some((x) => x.x[p] != null)).slice(0, 7);
    return `<div class="sw-scroll"><table class="sw-t"><thead><tr><th scope="col">${esc(cap(spec.one))}</th>${props.map((p) => `<th scope="col"${def.fields[p].type === "number" ? ' class="n"' : ""}>${esc(c.name(p))}</th>`).join("")}</tr></thead><tbody>${xs.slice(0, 200).map((x) => `<tr class="${x.key === c.view.key ? "is-open" : ""}"><th scope="row"><button type="button" class="sw-open" id="sw-${esc(x.key)}"${go({ ...keep(c.view), key: x.key })}>${esc(x.title)}</button>${x.late ? LATE : ""}</th>${props.map((p) => `<td data-l="${esc(c.name(p))}"${def.fields[p].type === "number" ? ' class="n"' : ""}>${p === r.state ? stateTag(spec, x.stands) : esc(val(x.x[p], def.fields[p], today))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${xs.length > 200 ? `<p class="sw-more">The first 200 of ${n$(xs.length)}. Download has all of them.</p>` : ""}${c.draft ? "" : `<div class="sw-out">${outRow({ thing: spec.of }, { row: false })}<button type="button" class="ws-btn" data-sw-print>Print</button></div>`}`;
  },
};

// ── the one that is open ──
/** Where it is among its steps, each done one with its day where one was kept. */
function stepsLine(c, x) {
  const all = c.spec.kinds[0].def.properties[c.r.state].choices, i = all.indexOf(x.stands), shown = [RUN_OUT, PAST].includes(x.stands) ? [x.stands, ...all] : all;
  return `<ol class="sw-steps">${shown.map((s) => { const k = all.indexOf(s); const signs = c.r.sign && c.spec.done.includes(s) && !x.x[c.r.sign], said = c.works && s !== x.stands && s !== x.state && !signs ? `<button type="button"${c.set(x, { [c.r.state]: s })}>${esc(s)}</button>` : esc(s); return `<li class="${s === x.stands ? `is-now${colour(c.spec, s)}` : k < i ? "is-past" : ""}"${s === x.stands ? ' aria-current="step"' : ""}>${said}</li>`; }).join("")}</ol>`;
}
/** The days it takes on its machine, set against the day it is due. */
function daysLine(c, x) {
  const { r, today } = c, due = r.due && !c.hides(r.due) ? x.x[r.due] : null, start = x.days[0]?.day;
  if (!start) return "";
  const from = start < (due ?? start) ? start : due ?? start, to = [x.ends, due].filter(Boolean).sort().at(-1), span = Math.min(14, Math.max(5, between(from, to) + 1)), run = new Map(x.days.map((d) => [d.day, d.hours])), days = Array.from({ length: span }, (_, i) => plus(from, i)), most = hoursOf(c.spec, c.ont, x.x[r.lane]) || 8, high = (d) => (run.has(d) ? Math.min(100, Math.max(12, Math.round((run.get(d) / most) * 100))) : 0);
  return `<div class="sw-days" role="img" aria-label="Runs ${day(start)}${x.ends !== start ? ` to ${day(x.ends)}` : ""}${due ? `, due ${day(due)}` : ""}">${days.map((d) => `<span class="${run.has(d) ? "is-run" : ""}${high(d) > 80 ? " is-full" : ""}${d === due ? " is-due" : ""}${due && d > due && run.has(d) ? " is-over" : ""}${d === today ? " is-today" : ""}"><i style="height:${high(d)}%"></i><b>${+d.slice(8, 10)}</b>${d === due ? "<em>Due</em>" : ""}</span>`).join("")}</div>`;
}
function sums(c, x) {
  const m = x.money;
  if (m.price == null) return `<p>Put in its price, its hours and what its materials came to, and what it made shows here.</p>`;
  const cost = m.hours != null && m.rate != null ? cents(m.hours * m.rate) : null, top = Math.max(m.price, (cost ?? 0) + (m.bills ?? 0), 1), bar = (name, v, cls, how = "") => `<li><span>${name}</span><i><i class="${cls}" style="width:${v ? Math.max(1, Math.round((Math.abs(v) / top) * 100)) : 0}%"></i></i><b>${v == null ? "?" : money(v)}</b>${how ? `<em>${how}</em>` : ""}</li>`;
  return `<ul class="sw-sum">${bar("Price", m.price, "")}${bar("Hours", cost, "is-cost", m.hours == null ? "Not in yet" : m.rate == null ? `${n$(m.hours)} hours. Say what an hour costs you.` : `${n$(m.hours)} hours at ${money(m.rate)}`)}${bar("Materials", m.bills, "is-cost", m.bills == null ? "Not in yet" : "")}${m.made == null ? "" : bar(m.made < 0 ? "Lost" : "Made", m.made, m.made < 0 ? "is-neg" : "is-made", "The price, less the hours and the materials")}</ul>`;
}
function whyLate(c, x) {
  const due = x.x[c.r.due], a_day = c.r.lane ? hoursOf(c.spec, c.ont, x.x[c.r.lane]) : 0;
  if (x.why_late === "past") return `It was due ${day(due, c.today)}.`;
  return `${n$(x.x[c.r.hours])} hours at ${n$(a_day)} a day from ${day(x.put ?? x.days[0].day)}${x.ahead ? `, with ${n$(x.ahead)} hours ahead of it on ${esc(x.x[c.r.lane])},` : ""} ends ${day(x.ends)}. It is due ${day(due)}.`;
}
const LONG = 3;
function field(c, x, p, { of = c.spec.of, def = c.def, item = null, words = false } = {}) {
  const f = def.fields[p], v = item ? item[p] : x?.x[p], id = `sw-f-${p}`, link = c.ont.links[`${of}__${p}`], list = def.choices?.[p];
  const attr = x || item ? ` data-sw-field="${esc(p)}" data-was="${esc(v ?? "")}"` : "", base = `id="${id}" name="${esc(p)}"${attr}`;
  const names = link ? c.ont.things(link.to).slice(0, 400).map((t) => t._title) : f.type === "text" && !list && p !== c.r.notes && p !== def.keyProp ? [...new Set(c.rows.map((y) => y.x[p]).filter(Boolean))].slice(0, 60) : [];
  const box = list ? `<select ${base}><option value=""></option>${list.map((o) => `<option${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>` : f.type === "yes/no" ? `<select ${base}><option value=""></option>${["Yes", "No"].map((o) => `<option${(v === true && o === "Yes") || (v === false && o === "No") ? " selected" : ""}>${o}</option>`).join("")}</select>`
    : p === c.r.notes ? `<textarea ${base} rows="2" maxlength="300">${esc(v ?? "")}</textarea>` : `<input ${base} ${f.type === "date" ? 'type="date"' : f.type === "number" ? 'type="text" inputmode="decimal"' : 'type="text" maxlength="200"'} value="${esc(v ?? "")}" autocomplete="off"${names.length ? ` list="${id}-l"` : ""}>${names.length ? `<datalist id="${id}-l">${names.map((o) => `<option value="${esc(o)}">`).join("")}</datalist>` : ""}`;
  const name = of === c.spec.of ? c.name(p) : cap(p.replace(/_/g, " "));
  // what is there reads as words, and opens to change when it is pressed
  if (words) return `<div class="sw-w" data-sw-w><span id="${id}-n">${esc(name)}</span>${c.works ? `<button type="button" data-sw-edit aria-labelledby="${id}-n ${id}-v"><b id="${id}-v">${esc(val(v, f, c.today))}</b></button><div hidden>${box.replace("<input ", `<input aria-label="${esc(name)}" `).replace("<select ", `<select aria-label="${esc(name)}" `).replace("<textarea ", `<textarea aria-label="${esc(name)}" `)}</div>` : `<b>${esc(val(v, f, c.today))}</b>`}</div>`;
  return `<div class="sw-fl${p === c.r.notes ? " is-wide" : ""}"><label for="${id}">${esc(name)}${f.unit === "$" ? " ($)" : ""}</label>${c.works || !x ? box : `<span>${esc(val(v, f, c.today)) || "Not in yet"}</span>`}</div>`;
}
function thing(c, x) {
  const { spec, r, today } = c, next = r.state && !c.hides(r.state) ? stepsFrom(spec, x.state).next : null, who = r.customer && c.props.includes(r.customer) ? c.ont.get("customer", x.x[r.customer]) : null;
  const sub = [x.x[r.customer] && c.props.includes(r.customer) ? x.x[r.customer] : null, r.what && c.props.includes(r.what) ? x.x[r.what] : null].filter(Boolean).join(", ");
  const signs = next && spec.done.includes(next) && r.sign && !x.x[r.sign];
  const acts = !c.works ? "" : (next ? (signs ? `<form class="sw-sign" data-sw-form="${esc(JSON.stringify({ do: "set", of: spec.of, key: x.key, values: { [r.state]: next }, was: { [r.state]: x.state ?? null } }))}"><label for="sw-sign">Who signed for it?</label><input id="sw-sign" name="${esc(r.sign)}" maxlength="80" autocomplete="off"><button class="ws-btn ws-btn-1">${esc(next)}</button></form>` : `<button type="button" class="ws-btn ws-btn-1"${c.set(x, { [r.state]: next })}>${esc(next)}</button>`) : "")
    + (r.next && r.last && !c.hides(r.next) ? servicedToday(c, x) : "");
  const put = c.works && r.lane && !x.done && c.props.includes(r.lane) ? `<div class="sw-put"><div role="group" aria-label="${esc(c.name(r.lane))}">${c.lanes.slice(0, 12).map((l) => `<button type="button" class="ws-btn" aria-pressed="${x.x[r.lane] === l}"${c.set(x, { [r.lane]: x.x[r.lane] === l ? null : l })}>${esc(l)}</button>`).join("")}</div><div role="group" aria-label="${esc(c.name(r.day))}">${nextDays(today, runsOf(spec), x.x[r.day]).map((d) => `<button type="button" class="ws-btn" aria-pressed="${x.x[r.day] === d}"${c.set(x, { [r.day]: x.x[r.day] === d ? null : d })}>${WEEK[dow(d)]} ${+d.slice(8, 10)}</button>`).join("")}</div></div>` : "";
  const more = c.works && r.hours && spec.money && !c.hides(r.hours) && !x.done ? `<form class="sw-more-h" data-sw-more="${esc(r.hours)}" data-key="${esc(x.key)}"><label for="sw-plus">Hours worked</label><input id="sw-plus" name="by" inputmode="decimal" autocomplete="off"><button class="ws-btn">Add them</button></form>` : "";
  const picture = [r.state && !c.hides(r.state) ? stepsLine(c, x) : "", r.lane && !c.hides(r.day) ? daysLine(c, x) : "", x.late ? `<p class="sw-late">${esc(whyLate(c, x))}</p>` : ""].join("");
  const log = (inputsLog(c, x) ?? []).slice(-6).reverse(), last = [r.last, r.next, r.expires, r.back].filter((p) => p && c.props.includes(p) && x.x[p]);
  const facts = last.length ? `<p class="sw-fact">${last.map((p) => `${esc(p === r.expires && x.x[p] < today ? "Ran out" : c.name(p))} <b>${esc(day(x.x[p], today))}</b>${p !== r.last ? `, ${daysSaid(between(today, x.x[p]))}` : ""}`).join("<br>")}</p>` : "";
  const shown = c.props.filter((p) => p !== r.state && !(put && p === r.lane && c.lanes.length <= 12)), has = shown.filter((p) => x.x[p] != null && x.x[p] !== ""), none = shown.filter((p) => !has.includes(p));
  return thingHead({ mark: tile(MARK[c.spec.sort] ?? "list"), title: x.title, sub }) + (picture || facts || acts || put || more ? panel("", picture + facts + (acts ? `<div class="sw-acts">${acts}</div>` : "") + put + more, { attr: 'data-sw-work=""' }) : "")
    + (x.money ? panel("What it made", sums(c, x)) : "")
    + (has.length ? panel("", `<div class="sw-words" data-of="${esc(spec.of)}" data-key="${esc(x.key)}">${has.map((p) => field(c, x, p, { words: true })).join("")}</div>`) : "")
    + (c.works && none.length ? `<details class="sw-add"><summary>Add ${esc(addSaid(c, none))}</summary><div class="sw-fields" data-of="${esc(spec.of)}" data-key="${esc(x.key)}">${none.map((p) => field(c, x, p)).join("")}</div></details>` : "")
    + (who || log.length ? panel("", (who ? `<p><a href="#business?thing=customer&amp;key=${encodeURIComponent(who._key)}">${esc(who._title)} on your map</a></p>` : "") + (log.length ? `<ul class="sw-log">${log.map((l) => `<li><span>${esc(day(l.at.slice(0, 10), today))}</span> ${esc(l.who ?? "")}: ${esc(String(l.what).replace(/\b(20\d\d-\d\d-\d\d)\b/g, (d) => day(d, today)))}</li>`).join("")}</ul>` : "")) : "")
    + (c.works ? `<p class="sw-foot"><button type="button" class="ws-btn"${ask({ do: "gone", of: spec.of, key: x.key })}>Take it out</button></p>` : "");
}
const addSaid = (c, ps) => { const said = ps.slice(0, 3).map((p) => { const n = c.name(p).toLowerCase(), w = p === c.r.notes ? "note" : p === c.r.sign ? "name of who signed" : p === c.r.where ? "place" : p === c.r.why ? "reason" : p === c.r.who || p === c.r.holder ? "person" : p === c.r.started ? "start day" : p === c.r.finished ? "finish day" : c.def.fields[p].type === "date" && !/\b(?:day|date)\b/.test(n) ? `${n} day` : n; return /s$|^(?:what|who|where|how)\b/.test(w) ? w : `${/^[aeiou]/.test(w) ? "an" : "a"} ${w}`; }); return ps.length > 3 ? `${said.join(", ")} or more` : said.join(", ").replace(/, ([^,]+)$/, " or $1"); };
const daysSaid = (n) => (n === 0 ? "today" : n > 0 ? `in ${n$(n)} ${n === 1 ? "day" : "days"}` : `${n$(-n)} ${n === -1 ? "day" : "days"} ago`);
const nextDays = (today, runs, has = null) => { const out = []; for (let d = today; out.length < 5; d = plus(d, 1)) if (runs(d) || d === has) out.push(d); return out; };
/** "Inspected today": the last day is today, and the next one as far ahead as it was before. */
function servicedToday(c, x) {
  const { r, today } = c, did = r.last.replace(/^last_/, ""), was = x.x[r.last], next = x.x[r.next], gap = was && next && next > was ? between(was, next) : null;
  return `<button type="button" class="ws-btn ws-btn-1"${c.set(x, { [r.last]: today, ...(gap ? { [r.next]: plus(today, gap) } : {}) })}>${esc(cap(did))} today${gap ? `, next ${day(plus(today, gap), today)}` : ""}</button>`;
}
const inputsLog = (c, x) => c.log.get(x.key) ?? [];

function addForm(c) {
  const { spec, r, def } = c, first = [r.customer, r.supplier, r.what, r.item, r.lane, r.day, r.hours, r.holder, r.back, r.expires, r.next, r.due, r.where, r.why, r.who, r.price].filter((p, i, a) => p && a.indexOf(p) === i && c.props.includes(p)), rest = c.props.filter((p) => !first.includes(p) && p !== r.state && p !== r.finished && !Object.values(spec.stamps).includes(p));
  const open = [...first, ...rest].slice(0, 8);
  return thingHead({ mark: tile(MARK[c.spec.sort] ?? "list"), title: `Add ${an(spec.one).replace(/&#39;/g, "'")}` }) + panel("", `<form class="sw-fields" data-sw-add>${spec.auto ? "" : field(c, null, def.keyProp)}${open.map((p) => field(c, null, p)).join("")}<p class="sw-fl is-wide"><button class="ws-btn ws-btn-1">Add it</button><span class="sw-err" role="alert"></span></p></form>`);
}
function placeAdd(c) { return `<form class="sw-addplace" data-sw-place="${esc(c.place.id)}" data-keyname="${esc(c.ont.kinds[c.place.id].keyProp)}"><label for="sw-place">Add ${an(c.place.one)}</label><input id="sw-place" name="name" maxlength="60" autocomplete="off"><button class="ws-btn">Add it</button><span class="sw-err" role="alert"></span></form>`; }
function placePanel(c, item) {
  const { place, ont, rows, r, spec } = c, def = ont.kinds[place.id], on = rows.filter((x) => !x.done && x.x[r.place] === item._title), props = Object.keys(def.fields).filter((p) => p !== def.keyProp && !ont.hides?.(place.id, p));
  return thingHead({ mark: tile("thing"), title: item._title, sub: `${n$(on.length)} ${on.length === 1 ? spec.one : spec.many} on it` })
    + (props.length ? panel("", `<div class="sw-fields" data-of="${esc(place.id)}" data-key="${esc(item._key)}">${props.map((p) => (c.owns ? field(c, null, p, { of: place.id, def, item }) : `<div class="sw-fl"><label>${esc(cap(p.replace(/_/g, " ")))}</label><span>${esc(val(item[p], def.fields[p], c.today)) || "Not in yet"}</span></div>`)).join("")}</div>`) : "")
    + (on.length ? panel(cap(spec.many), `<ul class="sw-list">${on.map((x) => `<li><button type="button" class="sw-open"${go({ ...keep(c.view), key: x.key })}><b>${esc(x.title)}</b>${under(c, x)}</button>${stateTag(spec, x.state)}</li>`).join("")}</ul>`, { flush: true }) : "")
    + (c.owns && !on.length ? `<p class="sw-foot"><button type="button" class="ws-btn"${ask({ do: "gone", of: place.id, key: item._key })}>Take it out</button></p>` : "");
}

// ── the first ones in ──
function firstRows(c) {
  const { spec, r, def } = c, cols = [...new Set([def.keyProp, r.customer, r.supplier, r.what, r.lane, r.holder, r.hours, whenOf(spec), r.day].filter((p) => p && (p === def.keyProp || c.props.includes(p))))].slice(0, 5);
  if (!c.works) return partHead(spec.name) + `<p class="ws-empty">Nothing is in it yet.</p>`;
  const box = (p, i) => { const f = def.fields[p], link = c.ont.links[`${spec.of}__${p}`]; return `<td><input name="${esc(p)}" aria-label="${esc(c.name(p))}, line ${i + 1}" ${f.type === "date" ? 'type="date"' : f.type === "number" ? 'inputmode="decimal"' : `type="text" maxlength="200"${link ? ` list="sw-l-${esc(p)}"` : ""}`} autocomplete="off"></td>`; };
  // the list is already somewhere: the sheet comes first, then what can be copied out of one, and typing it in last
  return partHead(`Put your ${spec.many} in`) + `<div class="sw-first"><form data-sw-paste><p class="sw-sheet"><label class="ws-btn ws-btn-1" for="sw-file">Use a sheet you keep</label><input type="file" id="sw-file" class="sr" accept=".xlsx,.xls,.csv,.tsv,.txt,.json,.xml" data-sw-file><span>Excel, Google Sheets saved as Excel, or CSV</span></p><label for="sw-paste">Or paste it, one ${esc(spec.one)} a line</label><textarea id="sw-paste" name="text" rows="5" placeholder="${esc(pasteHint(c))}"></textarea><p><button class="ws-btn">Read it</button><span class="sw-err" role="alert"></span></p></form><div data-sw-read></div>`
    + `<form data-sw-five><h3>Or type a few</h3><div class="sw-scroll"><table class="sw-t sw-type"><thead><tr>${cols.map((p) => `<th scope="col">${esc(p === def.keyProp ? cap(spec.one) : c.name(p))}</th>`).join("")}</tr></thead><tbody>${[0, 1, 2, 3, 4].map((i) => `<tr data-sw-line>${cols.map((p) => box(p, i)).join("")}</tr>`).join("")}</tbody></table></div>${cols.filter((p) => c.ont.links[`${spec.of}__${p}`]).map((p) => `<datalist id="sw-l-${esc(p)}">${c.ont.things(c.ont.links[`${spec.of}__${p}`].to).slice(0, 400).map((t) => `<option value="${esc(t._title)}">`).join("")}</datalist>`).join("")}<p><button class="ws-btn">Put them in</button><span class="sw-err" role="alert"></span></p></form></div>`;
}
const pasteHint = (c) => [c.def.keyProp, c.r.customer, whenOf(c.spec)].filter((p) => p && (p === c.def.keyProp || c.props.includes(p))).map((p) => (p === c.def.keyProp ? cap(c.spec.one) : c.name(p))).join(", ");
export function pasteCard(got, spec, ont, today) {
  const def = ont.kinds[spec.of], props = [def.keyProp, ...Object.keys(def.fields).filter((p) => p !== def.keyProp && got.rows.some((x) => x[p] != null))].slice(0, 7);
  if (!got.n) return `<p class="ws-empty">${got.had ? "Every one of those is here already." : "I couldn't read a name on any line."}</p>`;
  return `<section class="sw-look"><h3>${n$(got.n)} ${got.n === 1 ? esc(spec.one) : esc(spec.many)} read</h3><div class="sw-scroll"><table class="sw-t"><thead><tr>${props.map((p) => `<th scope="col">${esc(p === def.keyProp ? cap(spec.one) : label(p, spec))}</th>`).join("")}</tr></thead><tbody>${got.rows.slice(0, 8).map((x) => `<tr>${props.map((p) => `<td>${esc(val(x[p], def.fields[p], today))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${got.n > 8 ? `<p>And ${n$(got.n - 8)} more.</p>` : ""}${got.blank.length ? `<ul class="sw-notes">${got.blank.slice(0, 5).map((b) => `<li>${esc(b)}</li>`).join("")}${got.blank.length > 5 ? `<li>And ${n$(got.blank.length - 5)} more like that.</li>` : ""}</ul>` : ""}<p><button type="button" class="ws-btn ws-btn-1" data-sw-pasted>Put ${got.n === 1 ? "it" : `all ${n$(got.n)}`} in</button></p></section>`;
}

// ── changing it ──
const TRY_SAYING = (spec) => [!spec.has.customer && ["WORK", "SAMPLE", "OTHER"].includes(spec.sort) && "add who it's for", !spec.has.who && "add who looks after it", spec.has.state && spec.done.length && `call it finished instead of ${spec.done[0].toLowerCase()}`, spec.screens.some((s) => ["lanes", "calendar"].includes(s.draws)) && "show it by week", placeOf(spec) && `Sam runs the ${placeOf(spec).many}`].filter(Boolean).slice(0, 2);
/** The one or two things it could not tell from the words, each answered with their own choice already in. */
export function asksBox(spec) {
  return spec.asks.map((a) => `<div class="sw-ask"><label for="sw-ask-${esc(a.id)}">${esc(a.ask)}</label>${a.kind === "pick" ? `<select id="sw-ask-${esc(a.id)}" data-sw-ask="${esc(a.id)}">${a.choices.map((o) => `<option value="${esc(o.key)}"${o.key === a.picked ? " selected" : ""}>${esc(o.name)}</option>`).join("")}</select>` : `<input id="sw-ask-${esc(a.id)}" data-sw-ask="${esc(a.id)}" value="${esc(a.picked ?? "")}" placeholder="${esc(a.hint ?? "")}" autocomplete="off">`}</div>`).join("");
}
export function changeBox(spec, app, draft) {
  const last = app?.versions?.at(-1), cannot = [...spec.cannot];
  return `<form class="sw-change" data-sw-change><label for="sw-change">Change it by saying so</label><textarea id="sw-change" name="words" rows="2" maxlength="200" placeholder="${esc(TRY_SAYING(spec)[0] ?? "add the color")}"></textarea><button class="ws-btn">Show me</button><div data-sw-look></div></form>`
    + (cannot.length ? `<details class="sw-not"${draft ? " open" : ""}><summary>What it doesn't do</summary><ul>${cannot.map((x) => `<li>${esc(x.what)} ${esc(x.does)}</li>`).join("")}</ul></details>` : "")
    + (draft ? "" : `<details class="sw-not"><summary>Put back or take out</summary><p>${last ? `<button type="button" class="ws-btn"${ask({ do: "earlier" })}>Undo "${esc(last.said)}"</button>` : ""}<button type="button" class="ws-btn"${ask({ do: "off" })}>Take it out</button></p></details>`);
}
export const changeCard = (does) => `<ul>${does.map((d) => `<li>${esc(d)}</li>`).join("")}</ul><p><button type="button" class="ws-btn ws-btn-1" data-sw-keep>Keep it</button><button type="button" class="ws-btn" data-sw-leave>Leave it</button></p>`;

