/**
 * One piece of the owner's software, put together for its screen (docs/build/BUILD.md): #business?build=<its name>, for a list they keep
 * or one ready for them, and #business?build=gap:<id>, for something bigger they asked for that nothing is built from yet
 * (lib/takes.js). What it is wired into is read out of the list itself (lib/build_map.js), where they see it is read from
 * what is true today, and one of its rows is followed back to their file lines (lib/build_trace.js). lib/build_page.js draws it.
 *
 *   buildParams(sp)                          { build, row } of an address, or {}
 *   buildScreenOf(inputs, params, ctx)       the screen's HTML. ctx: { proposals, discovery, href, ont, seat, me, day, board, listFor }
 *        proposals(name)  the lists ready for them that are called that, worked out only when the one asked for is not one they keep
 *        ont          the map as this person sees it (lib/access.js veil); board(name): who has what (lib/work.js)
 *        drafts()     the lists their own AI built with them, waiting for a yes (lib/ai_draft.js); history: what was done to their lists, from
 *                     the log, for Argo's card (lib/build_history.js); zone: the business's own
 *        listFor      for a person who may not see everything: a kept list as they see it, or null (lib/access_lists.js)
 *   showsFor(kept, inputs, ctx)              where a kept list shows, and the one next step its owner can take
 *   buildAt(name), planAt(id)                the addresses; gapAt(gap, inputs): the one a gap said before has, or null
 *
 * Access (docs/build/ACCESS.md): what is only ready, and what is only asked for, is a full seat's. Anyone else opens a kept list that is
 * theirs to see, on their own map: without the owner's words, what they may not see, or any button that changes it.
 *
 * Pure: no clock, no storage, no network.
 */
import { lastDay } from "./last_day.js";
import { checksCard, versionsCard } from "./argo_page.js";
import { daySaid, historyOf } from "./build_history.js";
import { wantsOf, planWiring, wiringOf } from "./build_map.js";
import { buildScreen, planScreen } from "./build_page.js";
import { traceOf } from "./build_trace.js";
import { needAction } from "./built_page.js";
import { needSaid } from "./onboarding_page.js";
import { businessHref } from "./owner_business.js";
import { gapsView } from "./owner_gaps.js";
import { HELD, RECALLED, WEEKDAYS, groupOf, mapOf, namedLists, ownResult, ownSaid, whenSaid, workingOf } from "./own.js";
import { withPages } from "./own_pages.js";
import { mapShape } from "./ontology.js";
import { homeOf } from "./pages.js";
import { groupsOf } from "./shelf_page.js";
import { staffNeed } from "./staff_page.js";
import { reportOf } from "./weekly_report.js";

/** Rows named on the screen: enough to judge it by. "Work through them" opens them all. */
export const FOUND = 5;
const PEOPLE = 3;
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const objects = (xs) => (Array.isArray(xs) ? xs.filter((x) => x && typeof x === "object") : []);

export function buildParams(sp) {
  const build = (sp.get("build") ?? "").slice(0, 80) || null;
  return build ? { build, row: (sp.get("row") ?? "").slice(0, 300) || null } : {};
}
export const buildAt = (name) => businessHref({ build: name });
export const planAt = (id) => businessHref({ build: `gap:${id}` });
/** Where a gap they have said before opens, or null while Hubris still asks what they meant. */
export function gapAt(gap, inputs) {
  const g = gapsView({ gaps: [gap], inputs, asOf: lastDay(inputs.rows, inputs.today) || null, own: inputs.own })?.gaps[0];
  return g && !g.guess && !g.missing && (g.name || g.plan) ? planAt(gap.id) : null;
}

/** Where a kept list shows, each read from what is kept; then at most one step nobody has taken yet, which this owner could take now. */
export function showsFor(kept, inputs, { board = null, href = businessHref, total = 0, full = true, me = {}, given = null } = {}) {
  const every = kept.every, out = [every === 0 ? { icon: "list", name: "In Built", says: whenSaid(0), href: href({ tool: kept.name }) } : { icon: "calendar", name: "Today", says: whenSaid(every), href: "#home" }];
  const people = (board?.by ?? []).filter((p) => p.id && p.n > 0), many = (n) => `Has ${n.toLocaleString("en-US")} of them`;
  for (const p of people.slice(0, PEOPLE)) out.push({ icon: "people", name: p.name, says: p.name === "You" ? many(p.n).replace("Has", "Have") : many(p.n), href: href({ tool: kept.name }) });
  if (people.length > PEOPLE) out.push({ icon: "people", name: `${people.length - PEOPLE} more people`, says: "Have some of them", href: href({ tool: kept.name }) });
  // a page is whoever it was given to's to open; a full seat opens them all
  const pages = objects(inputs.setup?.pages).filter((p) => !p.off && typeof p.id === "string" && (full || objects(p.for).some((x) => x.id === me.id)) && objects(p.parts).some((x) => x.as !== "note" && homeOf(x, inputs.own)?.name === kept.name));
  for (const p of pages) out.push({ icon: "thing", name: p.name, says: "A page it is on", href: href({ page: p.id }) });
  if (!full) return out;
  const report = reportOf(inputs);
  if (report?.lists.includes(kept.name)) out.push({ icon: "calendar", name: "Weekly report", says: `Every ${WEEKDAYS[report.day]} morning`, href: href({ report: 1 }) });
  const rules = objects(inputs.setup?.rules).filter((r) => r.on && r.list && same(r.list.name, kept.name));
  for (const r of rules) out.push({ icon: "edit", name: r.name, says: "A rule that acts on new ones", href: href({ rule: r.id }) });
  const others = (board?.picks ?? []).filter((p) => p.can && p.id !== me.id);
  const next = total && others.length && !people.length ? { icon: "people", name: "Your people", says: "Give each one to somebody", href: href({ tool: kept.name }) }
    : board && !rules.length ? { icon: "edit", name: "New ones", says: "Say what happens with each", href: href({ rule: "new", list: kept.name }) }
      : !pages.length ? { icon: "thing", name: "A page", says: "Put it beside your others", href: href({ pages: "pick", add: kept.name }) } : null;
  if (next) out.push({ ...next, on: false });
  return out;
}

/** The buttons of a build, by the state it is in, and what else can be done with it, a press further in. */
function actsOf({ kept = null, ready = null, now = null, gap = null, needs = null, inputs }) {
  const out = { main: [], more: [] };
  if (ready) {
    out.main.push(...(needs && needAction(needs) ? [{ html: needAction(needs) }] : []), { label: needs ? "Turn it on for then" : "Turn it on", keep: ready.key, main: !needs }, { label: "Change it", href: businessHref({ shape: 1, from: `ready:${ready.key}` }) });
    if (gap) out.more.push({ label: "Take out what you said", dropGap: gap.id });
    return out;
  }
  // one shown from its earlier version, or not shown at all, is put back or taken out before it is changed
  if (needs && needAction(needs)) out.main.push({ html: needAction(needs) });
  if (now === kept) out.main.push({ label: "Change it", href: businessHref({ shape: kept.name }) });
  out.main.push({ label: "Take it out", drop: kept.name });
  if (now === kept) out.more.push({ label: "Copy it", href: businessHref({ shape: 1, from: `copy:${kept.name}` }) }, { label: "Put it on a page", href: businessHref({ pages: "pick", add: kept.name }) }, { label: "Do something with new ones", href: businessHref({ rule: "new", list: kept.name }) });
  if (gap) out.more.push({ label: "Take out what you said", dropGap: gap.id });
  out.group = { name: kept.name, now: groupOf(kept) ?? "", all: groupsOf(namedLists(inputs.own).map((o) => ({ group: groupOf(o) }))) };
  return out;
}

/** Whose words a build came from: the gap they said, the question they asked, or what Hubris itself saw in their files. */
function wordsOf(o, { gap = null, ready = null } = {}) {
  if (gap) return { by: "You said", words: gap.words };
  const from = ready?.from, own = ready ? ["gap", "asked"].includes(from) : !o.proposed || String(o.proposed).startsWith("g:");
  return o.asked ? { by: own ? "You asked" : "It answers", words: o.asked } : null;
}

/** What they said that a list they already had on answers: their own words stand on it, as they do in Built's table. */
function alsoSaid(name, gaps, inputs, asOf) {
  const g = (gapsView({ gaps, inputs, asOf, own: inputs.own })?.gaps ?? []).filter((x) => x.state !== "heard" && x.name && same(x.name, name)).at(-1);
  return g ? gaps.find((x) => x.id === g.id) ?? null : null;
}

/** Each row with whose page its name opens, and the thing it is, so it can be followed back. */
function foundOf(o, result, inputs, asOf) {
  const paged = withPages([{ name: o.name, rows: result.rows }], [o], mapOf(inputs, asOf), inputs)[0].rows;
  return result.rows.map((r, i) => { const p = paged[i]?.page ? new URLSearchParams(paged[i].page.split("?")[1]) : null; return { ...r, page: paged[i]?.page ?? null, on: r.on ?? (p ? { kind: p.get("thing"), key: p.get("key") } : null) }; });
}

export function buildScreenOf(inputs, { build, row = null }, ctx) {
  const { ont, seat, me = {}, href = businessHref, board = () => null, proposals = () => [], drafts = () => [], history = [], zone = null, discovery = null, listFor = null } = ctx;
  const said = objects(inputs.setup?.gaps), asOf = lastDay(inputs.rows, inputs.today) || null;
  if (build.startsWith("gap:")) {
    if (!seat.full) return notHere(false);
    const mine = said.find((g) => g.id === build.slice(4)), g = mine && gapsView({ gaps: [mine], inputs, asOf, own: inputs.own })?.gaps[0];
    // built, or ready, since the address was kept: that is what it is now
    if (g?.name) return buildScreenOf(inputs, { build: g.name, row }, ctx);
    if (!g?.plan) return notHere(true);
    return planScreen({ w: planWiring(g.plan, { inputs, ont }), words: g.words, plan: g.plan, href, id: g.id });
  }
  const kept = namedLists(inputs.own).find((o) => same(o.name, build));
  // one their own AI built with them, waiting for their yes (lib/ai_draft.js): theirs alone to open
  if (build.startsWith("ai:")) { const d = seat.role === "owner" ? drafts().find((x) => (x.key === build || x.older.includes(build.slice(3))) && x.does === "keep") : null; return d ? draftScreen(d, inputs, { row, ont, href, asOf }) : answeredAlready(build, inputs, seat, ctx); }
  if (!seat.full) return theirs(kept, kept && asOf ? listFor(kept, asOf) : null, inputs, { row, ont, href, board, me });
  const ready = kept ? null : proposals(build).find((p) => same(p.name, build)) ?? null;
  if (!kept && !ready) return notHere(true);
  const now = kept ? workingOf(kept, inputs, asOf) : null, o = kept ? (now ? { ...now, name: kept.name } : kept) : ready.own;
  const from = String(kept?.proposed ?? ready?.key ?? "").match(/^g:([^:]+)/)?.[1], gap = from ? said.find((g) => g.id === from) ?? null : kept && said.length ? alsoSaid(kept.name, said, inputs, asOf) : null;
  const held = kept && !now, r = held ? { rows: [], total: 0, needs: null } : ownResult(o, inputs, asOf, { files: true, max: ROWS_READ }), needs = held ? null : !asOf ? "invoices with a date on each" : r.needs;
  const wants = wantsOf(needs), state = held || (needs && !wants) ? "stuck" : needs ? "waits" : kept ? "on" : "ready";
  const b = kept && !held && !needs ? board(kept.name) : null;
  const shows = kept ? showsFor(o.every === kept.every ? kept : { ...kept, every: o.every }, inputs, { board: b, total: r.total, me, href }) : [{ icon: o.every === 0 ? "list" : "calendar", name: o.every === 0 ? "In Built" : "Today", says: whenSaid(o.every) }];
  // one that shows nothing yet has no next step but the file it waits on
  const seen = state === "on" || state === "ready" ? shows : shows.filter((s) => s.on !== false);
  const found = foundOf(o, r, inputs, asOf), w = wiringOf(o, { inputs, ont, state, shows: seen, today: needs || held ? null : r.total, wants });
  return buildScreen({ w: { ...w, built: { ...w.built, name: kept?.name ?? ready.name } }, asked: wordsOf(o, { gap, ready }), said: held ? "" : ownSaid(o, mapShape(inputs.setup)), kept: Boolean(kept), when: kept ? null : ready.when, since: kept?.made_at ?? null,
    note: held ? HELD : now && now !== kept ? RECALLED : needs ? needSaid(needs) : "", acts: actsOf({ kept, ready, now, gap, needs, inputs }),
    ...rowsAnd(found, r.total, row, (x) => traceOf(o, x, { inputs, ont })), href,
    argo: kept ? versionsCard(kept.name, historyOf(kept, { log: history, inputs, asOf, day: daySaid(zone) })) : "" });
}

/** A day as the business has it, in the words of a page. */

/** A list the owner's own AI built with them: the same screen, in the state of waiting for a yes, with what Argo checked. */
function draftScreen(d, inputs, { row, ont, href, asOf }) {
  const o = d.own, wants = wantsOf(d.needs), found = d.why || d.needs ? [] : foundOf(o, { rows: d.rows.slice(0, ROWS_READ) }, inputs, asOf);
  const w = wiringOf(o, { inputs, ont, state: d.why ? "stuck" : "draft", shows: [{ icon: o.every === 0 ? "list" : "calendar", name: o.every === 0 ? "In Built" : "Today", says: whenSaid(o.every), on: false }], today: d.today, wants });
  const say = (yes, label, main) => ({ html: `<button class="${main ? "ow-yes" : "ws-btn"}" type="button" data-proposal="${d.id}" data-proposal-yes="${yes}" data-over="${d.over}">${label}</button>` });
  const main = d.why ? [say(0, "Clear it")] : [say(1, d.replaces ? "Turn on this version" : "Turn it on", true), { label: "Change it first", href: href({ shape: 1, from: `ready:${d.key}` }) }, say(0, "No, leave it off")];
  return buildScreen({ w: { ...w, built: { ...w.built, name: d.name, at: d.key } }, asked: d.asked ? { by: "Your AI says you asked", words: d.asked } : null, said: d.said, note: d.why ?? (d.needs ? needSaid(d.needs) : ""), acts: { main, more: [] },
    ...rowsAnd(found, d.today ?? 0, row, (x) => traceOf(o, x, { inputs, ont })), argo: checksCard(d), href });
}
/** A draft's address opened after it was answered: the list it became, or that it waits no more. */
function answeredAlready(build, inputs, seat, ctx) {
  // the address of one asked for earlier: the one that took its place was answered, and that is the list it became
  const now = (inputs.setup?.ai_answers ?? []).find((a) => a?.older?.includes?.(build.slice(3))), kept = seat.full ? namedLists(inputs.own).find((o) => o.proposed === build || (now && o.proposed === `ai:${now.id}`)) : null;
  return kept ? buildScreenOf(inputs, { build: kept.name }, ctx) : notHere(seat.full);
}
/** Rows worked out for the screen: past the first few only one picked by its address is looked up among them. */
const ROWS_READ = 50;

/** The rows shown, which of them can be followed back, and the one that is: the one picked, else the first that can be. */
function rowsAnd(found, total, row, trace) {
  const picked = row ? found.find((x) => x.on?.key === row) : null, shown = found.slice(0, FOUND);
  if (picked && !shown.includes(picked)) shown.splice(FOUND - 1, 1, picked);
  const traces = shown.map(trace), at = picked && traces[shown.indexOf(picked)] ? shown.indexOf(picked) : traces.findIndex(Boolean);
  return { rows: shown.map((x, i) => ({ who: x.who, says: x.says, page: x.page, key: x.on?.key ?? null, traced: Boolean(traces[i]), here: i === at })), total, trace: at < 0 ? null : traces[at] };
}

/** A kept list opened by someone the owner added: what they may see of it, and nothing to change it by. */
function theirs(kept, list, inputs, { row, ont, href, board, me }) {
  if (!list) return notHere(false);
  const r = list.result, needs = r.needs, wants = wantsOf(needs), state = needs ? (wants ? "waits" : "stuck") : "on", b = needs ? null : board(kept.name), seat = ont.seat;
  // the tool as they see it, so nothing left off for them is on the drawing or in the trace
  const o = list.tool ? { name: list.name, tool: list.tool, every: list.every } : { ...kept, asked: undefined };
  const by = b && { ...b, by: b.by.filter((p) => p.name === "You") };
  const w = wiringOf(o, { inputs, ont, state, shows: showsFor({ ...kept, every: list.every }, inputs, { board: by, full: false, me, href }), today: needs ? null : r.total, wants });
  // a file with a figure in it they may not see is said by what it is, never by its own name
  const cite = (p) => (seat?.costs && seat?.prices ? p : { ...p, file: null, from: null, line: typeof p.line === "number" ? p.line : null });
  const rows = r.rows.map((x) => { const p = x.page ? new URLSearchParams(x.page.split("?")[1]) : null; return { ...x, on: x.on ?? (p ? { kind: p.get("thing"), key: p.get("key") } : null) }; });
  return buildScreen({ w: { ...w, more: [] }, said: list.said, kept: true, theirs: true, note: list.recalled ?? (needs ? staffNeed(needs) : ""), ...rowsAnd(rows, r.total, row, (x) => traceOf(o, x, { inputs, ont, tool: list.tool, cite })), href });
}

/** One that is hidden and one that is not there read the same to someone the owner added, so the answer never says which lists are kept. */
const notHere = (full) => (full ? `<section class="ob ob-build" data-room-body="business"><p class="om-back"><a href="#built" data-back>← Back to Built</a></p><h1 class="ow-greeting">That one isn't in Built any more.</h1><p class="ow-line">Built shows every list you have on, what is ready for you and what you have asked for.</p></section>`
  : `<section class="ob ob-build" data-room-body="business"><p class="om-back"><a href="#home" data-back>← Back to Today</a></p><p class="ws-empty">That list is hidden for your role, or the owner no longer keeps it. The owner can change what you see in Settings, under Your people.</p></section>`);
