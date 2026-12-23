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
import { isOurs, nameAfter, nameClash } from "./list_name.js";
import { lastDay } from "./last_day.js";
import { checksCard, versionsCard } from "./argo_page.js";
import { daySaid, historyOf } from "./build_history.js";
import { planNow, wantsOf, planWiring, wiringOf } from "./build_map.js";
import { buildScreen } from "./build_page.js";
import { boxOf, firstBox } from "./build_box.js";
import { tableRows } from "./build_rows.js";
import { checkScreen, lineSaid, stageScreen } from "./build_stage.js";
import { checkOf } from "./covers.js";
import { listTile, tile } from "./icons.js";
import { knobsOf, triesIn, triesOut, turned } from "./knobs.js";
import { traceOf } from "./build_trace.js";
import { needAction, waitingOn } from "./built_page.js";
import { businessHref } from "./owner_business.js";
import { checkFor, gapsView, openedBy } from "./owner_gaps.js";
import { heardAs, tookOf } from "./took.js";
import { HELD, RECALLED, WEEKDAYS, groupOf, mapOf, namedLists, ownResult, ownSaid, sameList, toolOf, whenSaid, workingOf } from "./own.js";
import { discoveryOf, nounOf, proposeForGaps } from "./own_propose.js";
import { withPages } from "./own_pages.js";
import { mapShape } from "./ontology.js";
import { homeOf } from "./pages.js";
import { groupsOf } from "./shelf_page.js";
import { staffNeed } from "./staff_page.js";
import { reportOf } from "./weekly_report.js";
import { rowWork, workDone } from "./row_work.js";

/** Rows named on the screen: enough to judge it by. "Work through them" opens them all. */
export const FOUND = 5;
const PEOPLE = 3;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n$ = (n) => Number(n).toLocaleString("en-US");
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const objects = (xs) => (Array.isArray(xs) ? xs.filter((x) => x && typeof x === "object") : []);

export function buildParams(sp) {
  const build = (sp.get("build") ?? "").slice(0, 80) || null;
  if (!build) return {};
  const as = triesIn(sp.get("as")), box = (sp.get("box") ?? "").slice(0, 60);
  return { build, row: (sp.get("row") ?? "").slice(0, 300) || null, ...(Object.keys(as).length ? { as } : {}), ...(box ? { box } : {}), ...(sp.get("tab") === "map" || box || sp.get("row") ? { tab: "map" } : {}) };
}
export const buildAt = (name) => businessHref({ build: name });
export const planAt = (id) => businessHref({ build: `gap:${id}` });
/** Where a gap they have said before opens, or null while Hubris still asks what they meant. */
export function gapAt(gap, inputs) {
  const g = gapsView({ gaps: [gap], inputs, asOf: lastDay(inputs.rows, inputs.today) || null, own: inputs.own })?.gaps[0];
  return g && !g.missing && (g.check || g.name || g.plan) ? planAt(gap.id) : null;
}

/** Where a kept list shows, each read from what is kept; then at most one step nobody has taken yet, which this owner could take now. */
export function showsFor(kept, inputs, { board = null, href = businessHref, total = 0, full = true, me = {}, given = null } = {}) {
  const every = kept.every, out = [every === 0 ? { icon: "list", name: "In Build", says: whenSaid(0), href: href({ tool: kept.name }) } : { icon: "calendar", name: "Today", says: whenSaid(every), href: "#home" }];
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
    : board && !rules.length ? { icon: "edit", name: "When a new one lands on it", says: "Choose what happens", href: href({ rule: "new", list: kept.name }) }
      : !pages.length ? { icon: "thing", name: "A page", says: "Put it beside your others", href: href({ pages: "pick", add: kept.name }) } : null;
  if (next) out.push({ ...next, on: false });
  return out;
}

/** What else can be done with a list that is on or ready, a press further in. */
function moreOf({ kept = null, ready = null, now = null, gap = null, inputs }) {
  const out = [], say = gap ? [{ label: "Take out what you said", attr: `data-gap-drop="${esc(gap.id)}"` }] : [];
  if (ready) return [{ label: "Change it by hand", href: businessHref({ shape: 1, from: `ready:${ready.key}` }) }, ...say];
  if (now === kept) out.push({ label: "Change it by hand", href: businessHref({ shape: kept.name }) }, { label: "Copy it", href: businessHref({ shape: 1, from: `copy:${kept.name}` }) }, { label: "Put it on a page", href: businessHref({ pages: "pick", add: kept.name }) }, { label: "When a new one lands on it", href: businessHref({ rule: "new", list: kept.name }) });
  const all = groupsOf(namedLists(inputs.own).map((o) => ({ group: groupOf(o) })));
  return [...out, ...say, { html: `<form class="bw-group" data-shelf-put="${esc(kept.name)}"><label for="bw-g">Its group in Build</label><div><input id="bw-g" name="group" list="bw-groups" value="${esc(groupOf(kept) ?? "")}" maxlength="40" autocomplete="off" placeholder="Money, buying, the shop floor"><button class="ws-btn" type="submit">Put it there</button></div><datalist id="bw-groups">${all.map((x) => `<option value="${esc(x)}"></option>`).join("")}</datalist></form>` }];
}

/** Whose words a build came from: the gap they said, the question they asked, or what Hubris itself saw in their files. */
function wordsOf(o, { gap = null, ready = null } = {}) {
  if (gap) return { by: "You said", words: gap.words };
  const from = ready?.from, own = ready ? ["gap", "asked"].includes(from) : !o.proposed || String(o.proposed).startsWith("g:");
  return o.asked ? { by: own ? "You asked" : "It answers", words: o.asked } : null;
}

/** What they said last that this list answers, whether it was made from it or was there already: those words stand on it. */
function alsoSaid(name, gaps, inputs, asOf) {
  const g = (gapsView({ gaps, inputs, asOf, own: inputs.own })?.gaps ?? []).filter((x) => x.state !== "heard" && !x.check && x.name && same(x.name, name)).at(-1);
  return g ? gaps.find((x) => x.id === g.id) ?? null : null;
}

/** Each row with whose page its name opens, and the thing it is, so it can be followed back. */
function foundOf(o, result, inputs, asOf) {
  const paged = withPages([{ name: o.name, rows: result.rows }], [o], mapOf(inputs, asOf), inputs)[0].rows;
  return result.rows.map((r, i) => { const p = paged[i]?.page ? new URLSearchParams(paged[i].page.split("?")[1]) : null; return { ...r, page: paged[i]?.page ?? null, on: r.on ?? (p ? { kind: p.get("thing"), key: p.get("key") } : null) }; });
}

export function buildScreenOf(inputs, { build, row = null, as = {}, box = null, tab = "app" }, ctx) {
  const { ont, seat, me = {}, href = businessHref, board = () => null, picks = () => [], proposals = () => [], drafts = () => [], history = [], zone = null, discovery = null, listFor = null } = ctx;
  const said = objects(inputs.setup?.gaps), asOf = lastDay(inputs.rows, inputs.today) || null;
  if (build.startsWith("gap:")) {
    if (!seat.full) return notHere(false);
    const [id, nth] = build.slice(4).split(":"), mine = said.find((g) => g.id === id), g = mine && heardAs(mine, { inputs, asOf });
    // what was made of it, held up beside their words until they press it (lib/covers.js); whole software opens at its own address after that
    // the second of two asked for in one sentence, by the same rule
    if (g && nth) {
      const p = proposeForGaps({ inputs, asOf, gaps: [mine] }).find((x) => x.key === `g:${id}:${nth}`), check = p ? checkFor(p, mine.words, { inputs }) : null;
      if (!p) return notHere(true);
      return check ? checkScreen({ id, words: mine.words, check, guess: p.guess }, { also: tookOf(mine, { name: p.name, own: p.own, inputs, asOf }).also, door: seat.role === "owner" }) : buildScreenOf(inputs, { build: p.name, row, as, box, tab }, ctx);
    }
    const held = g?.check ? g : g?.software ? heardAs(mine, { inputs: { ...inputs, setup: { ...inputs.setup, opened: {} } }, asOf }) : null;
    if (held?.check) return checkScreen(held, { also: tookOf(mine, { name: held.check.name, inputs, asOf }).also, door: seat.role === "owner" });
    // built, or ready, since the address was kept: that is what it is now
    if (g?.name) return buildScreenOf(inputs, { build: g.name, row, as, box, tab }, ctx);
    if (!g?.plan) return notHere(true);
    return bigger(g, inputs, { ont, href, build, box, asOf });
  }
  const kept = namedLists(inputs.own).find((o) => same(o.name, build));
  // one their own AI built with them, waiting for their yes (lib/ai_draft.js): theirs alone to open
  if (build.startsWith("ai:")) { const d = seat.role === "owner" ? drafts().find((x) => x.key === build && x.does === "keep") : null; return d ? draftScreen(d, inputs, { row, as, box, tab, ont, href, asOf, picks }) : answeredAlready(build, inputs, seat, ctx); }
  if (!seat.full) return theirs(kept, kept && asOf ? listFor(kept, asOf) : null, inputs, { row, ont, href, board, me });
  const off = kept ? null : objects(inputs.setup?.turned_off).find((x) => same(x.own?.name, build)) ?? null;
  const ready = kept ? null : off ? { name: off.own.name, key: off.own.proposed ?? "", own: off.own, off: true } : proposals(build).find((p) => same(p.name, build)) ?? null;
  if (!kept && !ready) return notHere(true);
  // made from words of theirs: nothing of it is drawn until they have pressed it, wherever they came from
  const heard = ready?.from === "discovery" && ready.heard ? discoveryOf(discovery)[ready.heard] ?? null : null, theirs1 = ready?.from === "gap" ? said.find((g) => g.id === ready.gap) ?? null : null;
  // the newest ask of theirs that opened this very list: one list may answer two asks
  const shows = said.length && inputs.setup?.opened ? checkOf("", { own: kept ?? ready.own, map: mapShape(inputs.setup), inputs }).shows : null, by = shows ? openedBy(inputs.setup, shows).map((id) => said.find((g) => g.id === id)).find(Boolean) ?? null : null;
  const check = ready && !ready.off && !by ? checkFor(ready, theirs1?.words ?? heard, { inputs }) : null;
  if (check) return checkScreen({ id: theirs1?.id ?? null, words: theirs1?.words ?? heard, check, guess: ready.guess }, { also: theirs1 ? tookOf(theirs1, { name: ready.name, own: ready.own, inputs, asOf }).also : [], door: seat.role === "owner" });
  const now = kept ? workingOf(kept, inputs, asOf) : null, o = kept ? (now ? { ...now, name: kept.name } : kept) : ready.own;
  const from = String(kept?.proposed ?? ready?.key ?? "").match(/^g:([^:]+)/)?.[1], asked = said.length ? alsoSaid(kept?.name ?? ready.name, said, inputs, asOf) : null, gap = (by && asked ? said[Math.max(said.indexOf(by), said.indexOf(asked))] : by ?? asked) ?? (from ? said.find((g) => g.id === from) ?? null : null);
  return worked({ o, name: kept?.name ?? ready.name, at: build, inputs, ont, href, asOf, me, as, box, tab, row, picks: picks(o), board: kept ? board(kept.name) : null,
    off: Boolean(ready?.off), held: Boolean(kept && !now), was: now && now !== kept ? RECALLED : "", state: kept ? "on" : "ready", kept, asked: heard ? { by: "You said on the call", words: heard } : wordsOf(o, { gap, ready }), took: gap ? tookOf(gap, { name: kept?.name ?? ready.name, own: o, kept: Boolean(kept), inputs, asOf }) : heard ? { id: null, ...checkOf(heard, { own: o, map: mapShape(inputs.setup), inputs }) } : null, more: moreOf({ kept, ready, now, gap, inputs }), argo: (h) => (kept ? versionsCard(kept.name, h) : ""), history: kept ? historyOf(kept, { log: history, inputs, asOf, day: daySaid(zone) }) : null });
}

/** Who new rows of a list go to: the person a rule of theirs gives them to (lib/rule_book.js), or null for nobody but the owner. */
export const goesTo = (setup, kept) => objects(setup?.rules).find((r) => r.on && r.do?.what === "give" && r.list && (r.list.made ? r.list.made === kept?.made_at : same(r.list.name, kept?.name))) ?? null;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** What a list is of, over its first column. */
const ONE = { stock: "Item", price: "Customer", order: "Customer", purchase_order: "Item", supplier_bill: "Supplier", quote: "Customer", job: "Customer", order_line: "Customer" };

/** What a list counts, for its box on the drawing: "8 customers", "15 months". */
function manyOf(own, n, inputs) {
  const by = toolOf(own, inputs)?.blocks?.find((b) => b.block === "pivot")?.rows[0]?.bucket, noun = nounOf(own, mapShape(inputs.setup)), one = by ?? (noun === "account" ? "customer" : noun);
  return n === 1 || one.endsWith("s") ? one : `${one}s`;
}

/** A list on its screen, kept, ready or its AI's, as it is or with what is being tried on it: everything lib/build_stage.js draws. */
function worked({ o, name, at, inputs, ont, href, asOf, me, as, box, tab, row, picks, board, off = false, held, was, state: base, kept = null, asked, more, argo, history, draft = null, took = null }) {
  const rule = kept ? goesTo(inputs.setup, kept) : null, mine = picks[0]?.id ?? null, whoNow = rule && picks.some((p) => p.id === rule.do.who) ? rule.do.who : mine;
  const t = turned(o, as, { inputs, picks, who: whoNow }), own = t.say ? o : { ...t.own, name }, tried = !t.say && Object.keys(as).length > 0 && (!sameList(own, o) || own.every !== o.every || t.who !== whoNow);
  const knobs = held ? [] : knobsOf(own, { inputs, picks, who: t.say ? whoNow : t.who });
  const got = held ? { columns: [], rows: [], total: 0, whole: true, needs: null, held: HELD } : asOf ? tableRows(own, { inputs, asOf, ont, knobs }) : { columns: [], rows: [], total: 0, whole: true, needs: "invoices with a date on each" };
  const needs = got.needs, waits = waitingOn(needs), wants = wantsOf(needs), state = got.held || (needs && !wants) ? "stuck" : needs ? "waits" : base, on = base === "on";
  const shows = on ? showsFor(own.every === kept.every ? kept : { ...kept, every: own.every }, inputs, { board: needs ? null : board, total: got.total, me, href }) : [{ icon: own.every === 0 ? "list" : "calendar", name: own.every === 0 ? "In Build" : "Today", says: whenSaid(own.every), ...(draft ? { on: false } : {}) }];
  const seen = ["on", "ready", "draft"].includes(state) ? shows : shows.filter((s) => s.on !== false), here = (more2) => href({ build: at, ...(Object.keys(as).length ? { as: triesOut(as) } : {}), ...more2 });
  const w = wiringOf(own, { inputs, ont, state, shows: seen, today: needs || got.held ? null : got.total, wants });
  const picked = box ?? (row ? "b" : null) ?? firstBox(w), listed = got.rows.filter((x) => x.in);
  const drawnW = { ...w, built: { ...w.built, name, many: manyOf(own, got.total, inputs), href: here({ box: "b" }), here: picked === "b" }, files: w.files.map((f) => ({ ...f, href: here({ box: `f:${f.id}` }), here: picked === `f:${f.id}` })), kinds: w.kinds.map((k) => ({ ...k, href: here({ box: `k:${k.kind}` }), here: picked === `k:${k.kind}` })) };
  const who = picks.find((p) => p.id === (t.say ? whoNow : t.who)), whoName = !who || who.id === mine ? "You" : who.name, lines = knobs.filter((k) => k.kind === "slide" && (k.value || !k.stops)).slice(0, 2);
  // four or five at most: what it reads, the line it is held to with how many are on it now, when it shows and who gets it
  const papers = (id) => { const [kind, no, whose] = PAPERS[id] ?? []; return kind && ont.kinds[kind] ? new Set(ont.things(kind).filter((x) => x[no]).map((x) => `${x[whose] ?? ""}|${x[no]}`)).size : 0; };
  const pieces = [
    ...w.files.filter((f) => f.id !== "entered" || !f.have).sort((a, b) => a.have - b.have).slice(0, 2).map((f) => ({ icon: tile(f.icon), name: f.id === "entered" ? f.name : `Your ${f.name.toLowerCase()}`, says: f.have ? (papers(f.id) ? n$(papers(f.id)) : "Have it") : f.says ?? "Needed", state: f.have ? "in" : "open", act: f.have || !needs ? "" : needAction(needs, { main: false }) })),
    ...(needs || got.held ? [] : [{ icon: listTile(name), name: lines.length ? lines.map((k, i) => `${i ? k.label.charAt(0).toLowerCase() + k.label.slice(1) : k.label} ${lineSaid(k.value, k.unit)}`).join(", ") : "What it found", says: `${n$(got.total)} now`, state: "in", live: true }]),
    { icon: tile("calendar"), name: own.every === 0 ? "In Build, when you open it" : `On Today, ${whenSaid(own.every).toLowerCase().replace(/(mon|tues|wednes|thurs|fri|satur|sun)day/, cap)}`, says: "", state: "in" },
    { icon: tile("people"), name: "Goes to", says: whoName, state: "in" }];
  const rows = got.rows.map((x) => {
    // the work on it, done here; what was done says so on the row, and one press takes it back (lib/row_work.js)
    const thing = x.on?.key && ont.kinds[x.on.kind] ? x.on : null, done = on && thing ? workDone(inputs.setup, name, thing) : null, w2 = thing && !done ? rowWork(own, thing, { ont, seat: ont.seat, href, at: Object.fromEntries(got.columns.map((c, i) => [c.by, x.cells[i]])) }) : null;
    return { ...x, href: thing ? href({ thing: thing.kind, key: thing.key }) : null, done: Boolean(done), did: done?.said ?? "",
      act: done ? `<button type="button" class="ws-btn" data-bs-unrow="${esc(done.id)}">Undo</button>` : w2?.fields ? `<button type="button" class="ws-btn" aria-expanded="false" data-bs-work="${esc(JSON.stringify({ ...w2, on }))}">${esc(w2.label)}</button>`
        : thing ? `<a class="ws-btn" href="${esc(w2?.href ?? href({ thing: thing.kind, key: thing.key }))}">${esc(w2?.label ?? "Open")}</a>` : "" };
  });
  const listRow = (x) => ({ ...x, says: "" }), first = got.rows[0]?.on?.kind ?? null;
  const theBox = picked === "b" ? followed(own, { inputs, asOf, ont, row, here, name }) : boxOf(picked, { w, rows: listed.map(listRow), of: first, inputs, ont, asOf, href });
  const buttons = [];
  if (draft?.why) buttons.push({ label: "Clear it", attr: `data-proposal="${esc(draft.id)}" data-proposal-yes="0"` });
  else if (draft) buttons.push({ label: "No, leave it off", attr: `data-proposal="${esc(draft.id)}" data-proposal-yes="0"` }, tried ? go("Turn it on") : { html: `<button class="hb-on" type="button" data-proposal="${esc(draft.id)}" data-proposal-yes="1">${draft.replaces ? "Turn on this version" : "Turn it on"}</button>` });
  else if (base === "ready") buttons.push(...(tried ? [undo] : []), go(off ? "Turn it back on" : "Turn it on"));
  else if (tried) buttons.push(undo, go("Turn on this version"));
  else buttons.push(...(needs || held ? [] : [{ label: "Work through them", href: href({ tool: name }) }]), { label: "Turn it off", attr: `data-bs-off="${esc(name)}"` });
  // the name says what the list says, also while something is tried on it (lib/list_name.js)
  const right = tried && isOurs(name) && !draft ? nameAfter(name, o, own, inputs) : name;
  if (right !== name) drawnW.built.name = right;
  return stageScreen({ at, name, title: right, clash: on && !tried && kept ? nameClash(kept, inputs) : null, off, state, tried, as: triesOut(as), asOf, when: `On, ${whenSaid(own.every).replace(/^E/, "e").replace(/^O/, "o")}`, one: ONE[first] ?? ont.kinds[first]?.name ?? "Name", asked, w: drawnW, pieces, knobs: needs || got.held ? [] : knobs, table: { ...got, rows }, box: theBox, tab,
    took: tried && took ? { ...took, id: null, left: [] } : took,
    line: t.say ? t.say : got.held ? "" : needs ? (waits ? `It's waiting on ${waits.on}.` : "") : tried ? (on ? "You're trying a change. The one that's on hasn't moved." : "Here it is with your change, on your own numbers.") : off ? "It's off. Turn it back on and it is as you left it." : draft ? "Your AI built this with you. Nothing of it is on until you say so." : on ? "It's on, and worked out again on every file you send." : took?.shows ? `${took.shows}${(took.counts ?? []).map((x) => ` I count “${x.said}” as ${x.as}.`).join("")} Nothing is on until you turn it on.` : "Here it is, on your own numbers. Move anything on it and it changes.",
    note: got.held ?? (needs ? (waits ? `It's waiting on ${waits.on}. ${waits.how}`.trim() : needs) : draft?.why ?? was), needs, buttons, more, asks: objects(inputs.setup?.changes_asked).filter((x) => same(x.list, name)), before: on && !tried ? history?.before ?? null : null, toolHref: href({ tool: name }), href,
    extra: draft && !tried ? argo() : "", under: on && history ? argo(history) : "", ownSaid: held ? "" : ownSaid(own, mapShape(inputs.setup)) });
}
/** The papers a file is made of: the kind on the map, the number each carries, and whose it is. */
const PAPERS = { invoices: ["order", "order", "account"], bills: ["supplier_bill", "bill", "supplier"] };
const go = (label) => ({ html: `<button class="hb-on" type="button" data-bs-on>${label}</button>` });
const undo = { label: "Undo", attr: "data-bs-undo" };
/** The list's own box, pressed: its rows, one of them followed back to the lines it stands on. */
function followed(o, { inputs, asOf, ont, row, here, name }) {
  const r = ownResult(o, inputs, asOf, { files: true, max: ROWS_READ }), got = rowsAnd(foundOf(o, r, inputs, asOf), r.total, row, (x) => traceOf(o, x, { inputs, ont }));
  return { follow: true, trace: got.trace, name, rows: got.rows.map((x) => ({ ...x, href: x.traced && !x.here ? here({ box: "b", row: x.key }) : null })), total: got.total };
}

/** Something bigger than a list, on the same screen: their words, each piece with what is in and what is missing, and the button that sends it. */
function bigger(g, inputs, { ont, href, build, box, asOf }) {
  const p = planNow(g.plan, ont), w = planWiring(p, { inputs, ont }), here = (b) => href({ build, box: b }), picked = box ?? firstBox(w);
  const pieces = [...p.yours.map((y) => ({ icon: tile(y.have ? "file" : "upload"), name: cap(y.what), says: y.have ? "Have it" : "Needed", state: y.have ? "in" : "open", act: y.have ? "" : needAction(y.what, { main: false }) })), ...p.ours.map((x) => ({ icon: tile("build"), name: cap(x), says: "We build it", state: "open" }))];
  return stageScreen({ at: build, name: w.built.name, state: "plan", plan: true, gap: g.id, asked: { by: "You said", words: g.words }, line: p.would.replace(/\.?$/, "."), pieces, knobs: [], w: { ...w, files: w.files.map((f) => ({ ...f, href: here(`f:${f.id}`), here: picked === `f:${f.id}` })), kinds: w.kinds.map((k) => ({ ...k, href: here(`k:${k.kind}`), here: picked === `k:${k.kind}` })) },
    box: boxOf(picked, { w, inputs, ont, asOf, href }), href, buttons: p.start ? [{ label: p.start.say, href: p.start.href }] : [], more: [{ label: "Take it out", attr: `data-gap-drop="${esc(g.id)}"` }], tab: "map" });
}

/** A list the owner's own AI built with them: the same screen, waiting for a yes, with what Argo checked. */
function draftScreen(d, inputs, { row, as, box, tab, ont, href, asOf, picks }) {
  return worked({ o: d.own, name: d.name, at: d.key, inputs, ont, href, asOf, me: {}, as: d.why ? {} : as, box, tab, row, picks: picks(d.own), board: null, held: Boolean(d.why), was: "", state: "draft", asked: d.asked ? { by: "Your AI says you asked", words: d.asked } : null,
    more: d.why ? [] : [{ label: "Change it by hand", href: href({ shape: 1, from: `ready:${d.key}` }) }], argo: () => checksCard(d), history: null, draft: d });
}
/** A draft's address opened after it was answered: the list it became, or that it waits no more. */
function answeredAlready(build, inputs, seat, ctx) {
  const kept = seat.full ? namedLists(inputs.own).find((o) => o.proposed === build) : null;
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
const notHere = (full) => (full ? `<section class="ob ob-build" data-room-body="business"><p class="om-back"><a href="#built" data-back>← Back to Build</a></p><h1 class="ow-greeting">That one isn't in Build any more.</h1><p class="ow-line">Build shows every list you have on, what is ready for you and what you have asked for.</p></section>`
  : `<section class="ob ob-build" data-room-body="business"><p class="om-back"><a href="#home" data-back>← Back to Today</a></p><p class="ws-empty">That list is hidden for your role, or the owner no longer keeps it. The owner can change what you see in Settings, under Your people.</p></section>`);
