/**
 * A list worked to done (docs/build/WORK.md): on each row of a list the owner keeps, who has it, whether it is to do,
 * waiting or done, the day it is due and a note. Kept in the business's setup as setup.work, one entry a row, known by
 * its list's name and the thing's kind and key, so it follows the thing and not the row it was drawn on.
 *
 * What is on a list is never stored: it is worked out again from today's files. So when a new file settles a row (an
 * invoice paid) its work closes by itself, and when the thing comes back onto the list it opens again, its history kept.
 *
 *   settle(inputs, { at })             the work as it stands on these files: { work, closed, reopened, moved }
 *   settleWork({ store, clientId, inputs, at })   the same, kept and logged (lib/agent.js, on every file and every hour)
 *   workAnswer(inputs, asked, ctx)     what a person changed on one or more rows: { setup, log, said }, or { say },
 *                                      with stale: true when somebody else changed a row first
 *   boardOf(inputs, name, ctx)         one list for the person looking: who has each row, and what is still open
 *   workToday(inputs, ctx)             Today's part: { mine, closed, lists, news }, or null when there is nothing
 *   release(work, id, by)              everything a person who left the business had, with nobody again
 *   ctx: { me: { id, name }, seat, today, people, ont }   ont: the map as they see it (lib/access.js veil)
 *
 * A person sees work only on lists that are theirs to open (lib/access_lists.js), and dollars only from a column they
 * may see. A note is read by whoever has the row, whoever wrote it, and those who see everything.
 * Pure but for settleWork: the clock comes in, no storage, no network. Nothing here sends anything.
 */
import { mayGive, seatOf, veil } from "./access.js";
import { listFor, saysFigure } from "./access_lists.js";
import { fold } from "./ontology.js";
import { businessHref, businessParams } from "./owner_business.js";
import { localNow } from "./local_time.js";
import { mapOf, namedLists, toolOf } from "./own.js";
import { listOf as asTable, runTool } from "./tool.js";
import { STATES } from "./work_page.js";
import { typedIn } from "./typed_in.js";
import { aiSaid, aiSum } from "./worked_out.js";
import { lastDay as lastOf } from "./last_day.js";

export { STATES };
/** The most rows with work on them a business keeps, the most changed in one save, and how much of each is kept. */
export const MAX_WORK = 1000, MAX_AT_ONCE = 200, MAX_NOTE = 300, MAX_LOG = 20;
/** How long a change reads as news on Today. */
export const NEWS_DAYS = 7;
export const OWNER_ID = "owner";
const NOTED = 5, MINE = 50, NEWS_LINES = 3;

const text = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const nameKey = (s) => String(s ?? "").trim().toLowerCase();
const idOf = (kind, key) => JSON.stringify([kind, key]);
const lastDay = ({ rows, today } = {}) => lastOf(rows, today) || null;
const zone = (setup) => setup?.time_zone ?? setup?.timezone ?? "America/Chicago";
const dayOf = (iso, setup) => localNow(new Date(iso), zone(setup)).date;
const n = (x) => x.toLocaleString("en-US");
const open = (e) => !e?.off && e?.state !== "done";
const realDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

// ── what is on a list today ──
/**
 * The one dollar column whose total means something: the one the list's own figures add up, else the one it is ordered
 * by, else the first it shows. A price or a cost of one thing adds up to nothing, so it is never taken.
 */
const EACH = /(^|_)(unit|price|cost|list|each|per|rate|avg|average|margin)(_|$)/;
function dollarsOf(tool, ont) {
  const table = tool.blocks.find((b) => b.block === "table"), props = ont.propertiesOf(tool.of);
  const calc = (p) => tool.blocks.find((b) => b.block === "calculation" && b.of === tool.of && b.name === p);
  // a job's price is what the whole job comes to
  const typed = typedIn(tool, ont);   // a number typed in, or a sum their AI made up, adds up to nothing the business has
  const adds = (p) => !typed.has(p) && !aiSum(tool, p) && (calc(p) ?? props[p])?.unit === "$" && (!EACH.test(p) || (tool.of === "job" && p === "price_usd"));
  const summed = tool.blocks.filter((b) => b.block === "figures").flatMap((b) => b.figures).filter((f) => f.measure.op === "sum").map((f) => f.measure.property);
  return [...summed.filter((p) => table.show.includes(p)), ...table.sort.map((s) => s.by), ...table.show].find(adds) ?? null;
}

/**
 * What a thing read off a line of a file is known by. Its key is that line's number, and the next file of purchase orders
 * puts another order on it, so its entry keeps these beside the key and is found by them.
 */
const LINED = { order_line: ["account", "order", "item", "date"], return: ["account", "number", "item", "date"], supplier_bill: ["supplier", "item", "date"], purchase_order: ["po", "supplier", "item", "ordered"] };
const signOf = (kind, x) => ({ ...Object.fromEntries(LINED[kind].map((p) => [p, x[p] ?? null])), code: x.code ?? null });
const signKey = (ont, kind, s) => JSON.stringify(LINED[kind].map((p) => (p === "account" ? ont.same("customer", s[p]) : p === "supplier" ? ont.same("supplier", s[p]) : fold(p === "item" ? s.code ?? s.item : s[p]))));
const signed = (ont, kind, key) => { const x = Object.hasOwn(LINED, kind) ? ont.get(kind, key) : null; return x ? { sign: signOf(kind, x) } : {}; };
/** Finds what an entry is on as the files now have it: ({ kind, key, sign }) => its key now, or one nothing else can have when it is gone. */
function finder(ont) {
  const byKind = new Map(), taken = new Set();
  return (e) => {
    if (!Object.hasOwn(ont.kinds, e.kind)) return e.key;
    if (e.sign && Object.hasOwn(LINED, e.kind)) {
      if (!byKind.has(e.kind)) { const m = new Map(); for (const x of ont.things(e.kind)) { const k = signKey(ont, e.kind, x); m.set(k, [...(m.get(k) ?? []), x._key]); } byKind.set(e.kind, m); }
      // the same item twice on one order: each entry has a line of its own
      const sign = signKey(ont, e.kind, e.sign), at = (k) => JSON.stringify([nameKey(e.list), e.kind, k]), free = (byKind.get(e.kind).get(sign) ?? []).filter((k) => !taken.has(at(k)));
      const key = free.includes(e.key) ? e.key : free[0] ?? `gone ${sign}`;
      taken.add(at(key));
      return key;
    }
    const now = ont.get(e.kind, e.key);
    if (now) return now._key;
    // an invoice, a payment or a price goes by its customer first: under the name that customer was joined to
    const [who, ...rest] = String(e.key).split("|");
    if (!rest.length) return e.key;
    if (e.kind === "price") rest[0] = ont.itemByName(rest[0]) ?? rest[0];
    return ont.get(e.kind, [ont.same("customer", who), ...rest].join("|"))?._key ?? e.key;
  };
}

/**
 * Every row of a list as lib/access_lists.js listFor gives it to one person, never only those shown: { column, rows:
 * [{ kind, key, title, usd }], sure }. Null for one whose rows are not things (a grid, a week, the whole business) or
 * that can't be worked out. sure is false where who is on it may have moved with the release and not with the files.
 */
function rowsOn(list, ont, grid = false) {
  if (!list || list.result.needs) return null;
  const sure = !list.recalled && !list.result.cut;
  if (!list.tool) {
    const seen = new Map();
    for (const r of list.result.rows) {
      const p = r.page ? businessParams(r.page) : null;
      if (p?.thing && p.key && !seen.has(idOf(p.thing, p.key))) seen.set(idOf(p.thing, p.key), { kind: p.thing, key: p.key, title: String(r.who), usd: null, ...signed(ont, p.thing, p.key) });
    }
    return seen.size || !list.result.total ? { column: null, rows: [...seen.values()], sure } : null;
  }
  // a board or a calendar is its cards still to do, as they stand on Today
  const { tool, block: table } = asTable(list.tool);
  // a report by month or by week counts everything there is: its rows are what it adds up, not things to finish
  if (table?.block !== "table" || grid) return null;
  const column = dollarsOf(tool, ont), whose = whoseOf(tool.of, ont);
  const show = [...(whose ? [whose] : []), ...(column ? [column] : [])];
  const ran = runTool({ ...tool, filters: [], blocks: [...tool.blocks.filter((b) => b.block === "calculation"), { ...table, fill: undefined, show, limit: Infinity }] }, ont, { credits: tool.of === "order" }), r = ran.blocks.at(-1);
  // a credit note still open that passes the list's own conditions is no row of it, and comes off what its invoices are owed (lib/list_moves.js)
  const credits = tool.of === "order" && ["total_usd", "left_usd"].includes(column) ? (ran.credits ?? []).filter((x) => x.open === true).map((x) => ({ kind: "order", key: x._key, title: called(x._title, whose ? x[whose] : null), usd: x[column] })) : [];
  return { column, sure, ...(credits.length ? { credits } : {}), rows: r.rows.map((x) => {
    return { kind: tool.of, key: x.key, title: called(x.title, whose ? x.values[0] : null), usd: column ? x.values.at(-1) : null, ...signed(ont, tool.of, x.key) };
  }) };
}
/** The property that says who a thing is with, where it has one this person may see, and the thing named with it: "Harlow Machine · 101". */
export const whoseOf = (kind, ont) => ["account", "supplier"].find((p) => kind !== (p === "account" ? "customer" : p) && Object.hasOwn(ont.propertiesOf(kind), p) && !ont.hides?.(kind, p));
export const called = (title, who) => (who && !String(title).toLowerCase().includes(String(who).toLowerCase()) ? `${who} · ${title}` : String(title));
const worked = new WeakMap();
/** Has a grid of its own, also where a person's role has it left out of what they see. */
const hasGrid = (kept, inputs) => Boolean(toolOf(kept, inputs)?.blocks?.some((b) => b.block === "pivot"));
/** One kept list for one person, or null when it is not theirs to open. The owner's own is worked out once for one reading of the files. */
function listOf(kept, inputs, { ont, seat }) {
  const asOf = lastDay(inputs), whole = seat.costs && seat.prices, had = whole ? worked.get(inputs) ?? worked.set(inputs, new Map()).get(inputs) : null;
  // the setup's own work never decides who is on a list; anything else it holds may
  if (had?.has(kept)) return had.get(kept);
  let out = null;
  try {
    const list = asOf ? listFor(kept, inputs, asOf, { ont, seat, max: kept.recipe || kept.tool ? 1 : Infinity }) : null;
    out = list && { name: kept.name, on: rowsOn(list, ont, hasGrid(kept, inputs)) };
  } catch { out = null; }
  had?.set(kept, out);
  return out;
}
const OWNER = seatOf({ role: "owner" });
/** Every row of one kept list for the owner, for a rule that watches it (lib/rule_book.js): { column, rows, sure }, or null. */
export const listRows = (kept, inputs) => listOf(kept, inputs, wholeCtx(inputs))?.on ?? null;
/** The same as one person may see it: ont is the map as they see it (lib/access.js veil). Null for a list that is not theirs or has no rows to follow. */
export const rowsSeen = (kept, inputs, { ont, seat }) => listOf(kept, inputs, { ont, seat })?.on ?? null;
/** May this person open this list, and are its rows things a person can be given? */
export const opensList = (kept, inputs, seat) => Boolean(listOf(kept, inputs, { ont: mapAs(inputs, seat), seat })?.on);
/** The map as one person sees it, where the caller has none made already. */
const mapAs = (inputs, seat) => veil(mapOf(inputs, lastDay(inputs)), seat);
const wholeCtx = (inputs) => ({ ont: mapOf(inputs, lastDay(inputs)), seat: OWNER });

/** Every row on every kept list, as the owner's own map has it: [{ kept, name, made, on }], on null for one with no rows to follow; to: the day the files reach (lib/list_moves.js). */
export function rowsOnLists(inputs) {
  const to = lastDay(inputs), ctx = to ? wholeCtx(inputs) : null;
  return Object.assign(to ? namedLists(inputs.own).map((kept) => ({ kept, name: kept.name, made: kept.made_at ?? null, on: listOf(kept, inputs, ctx)?.on ?? null })) : [], { to });
}

/**
 * The list each entry belongs to: the one of its name, or, where that name is gone, the one kept at the same moment
 * (made_at stays with a list through a change of name), so a list renamed keeps its work.
 */
export function homes(own) {
  const lists = namedLists(own), byName = new Map(lists.map((o) => [nameKey(o.name), o]));
  return (e) => {
    const named = byName.get(nameKey(e.list));
    if (named || !e.made) return named ?? null;
    const same = lists.filter((o) => o.made_at === e.made);
    return same.length === 1 ? same[0] : null;
  };
}

// ── what the files settle ──
const told = (e, line) => ({ ...e, at: line.at, log: [...(e.log ?? []), line].slice(-MAX_LOG) });

const settledNow = new WeakMap();
export function settle(inputs, { at = null } = {}) {
  if (at) return settleAt(inputs, at);
  // one reading of the files is asked about several times for one screen
  const had = inputs && settledNow.get(inputs);
  if (had && had.setup === inputs.setup && had.own === inputs.own && had.rows === inputs.rows) return had.now;
  const now = settleAt(inputs, null);
  if (inputs) settledNow.set(inputs, { setup: inputs.setup, own: inputs.own, rows: inputs.rows, now });
  return now;
}
function settleAt(inputs, at) {
  const was = Array.isArray(inputs?.setup?.work) ? inputs.setup.work.filter((e) => e && typeof e === "object" && e.kind && e.key != null) : [];
  // the files' last day says why a thing read from them left; one entered by hand leaves with what was entered
  const to = lastDay(inputs), closed = [], reopened = [];
  if (!was.length || !to) return { work: was, closed, reopened, moved: false };
  const ctx = wholeCtx(inputs), homeOf = homes(inputs.own), find = finder(wholeCtx(inputs).ont);
  // not kept yet: as of the last thing that came in, a file or something entered
  const stamp = at ?? [...Object.values(inputs.received ?? {}), inputs.setupAt].filter(Boolean).map(String).sort().at(-1) ?? `${to}T12:00:00.000Z`;
  let moved = false;
  const one = new Map();
  for (const e0 of was) {
    const kept = homeOf(e0);
    let e = e0;
    if (kept) {
      // a name joined to another since, or a list renamed: the entry goes by what each is called now
      const key = find(e);
      if (key !== e.key || kept.name !== e.list) { e = { ...e, key, list: kept.name }; moved = true; }
      const on = listOf(kept, inputs, ctx)?.on;
      // a list whose own file is out has nothing to say about who is on it
      if (on?.sure && ctx.ont.things(e.kind).length) {
        on.ids ??= new Set(on.rows.map((r) => idOf(r.kind, r.key)));
        const here = on.ids.has(idOf(e.kind, e.key)), v = kept.changed_at ?? null, changed = (e.v ?? null) !== v;
        // what the list asks was changed: that is why, and not a file
        const day = ctx.ont.kinds[e.kind].entered ? null : to, why = changed ? { changed: true } : {};
        if (!here && !e.off) { e = { ...told(e, { at: stamp, by: "files", did: { closed: day, ...why } }), off: { at: stamp, to: day, ...why } }; closed.push(e); moved = true; }
        // a day that has passed belongs to the last time round, and whoever left the business has it no more
        else if (here && e.off) {
          const { off: _o, due, ...rest } = e;
          e = { ...told(rest, { at: stamp, by: "files", did: { reopened: day, ...why } }), ...(due && due >= stamp.slice(0, 10) ? { due } : {}), ...(e.who ? {} : { who_name: null }), state: "todo" };
          reopened.push(e); moved = true;
        }
        if (changed) { e = { ...e, v }; moved = true; }
      }
    }
    // two names that became one thing: the later word stands, with both histories
    const id = JSON.stringify([nameKey(e.list), e.kind, e.key]), twin = one.get(id);
    if (twin) {
      const [first, last] = String(twin.at) <= String(e.at) ? [twin, e] : [e, twin];
      e = { ...last, log: [...(first.log ?? []), ...(last.log ?? [])].sort((a, b) => String(a.at).localeCompare(String(b.at))).slice(-MAX_LOG) };
      moved = true;
    }
    one.set(id, e);
  }
  return { work: [...one.values()], closed, reopened, moved };
}

export async function settleWork({ store, clientId, inputs, at }) {
  for (let now = inputs, tries = 0; tries < 4; tries++) {
    const s = settle(now, { at });
    if (!s.moved) return now;
    // kept only on the setup it was worked out from; what a person changed meanwhile is read and settled again
    if (await store.swapInput(clientId, "setup", { rows: { ...now.setup, work: s.work }, at, was: now.setupAt })) {
      const said = (es) => es.map((e) => ({ list: e.list, kind: e.kind, key: e.key }));
      if (s.closed.length || s.reopened.length) await store.log({ client_id: clientId, at, trigger: "catch_up", what: "work_settled", detail: { closed: said(s.closed), reopened: said(s.reopened) } });
      return store.inputs(clientId);
    }
    now = await store.inputs(clientId);
  }
  return inputs;
}

// ── a change ──
export const LEFT = "That list is hidden for your role, or the owner no longer keeps it.";
const GONE = "One of those has left the list since you opened it. Here it is as it stands now.";

/** Everyone a row can be given to, each with whether their role opens this list. people: the business's, or null. */
export function picksOf(kept, inputs, { me, people }) {
  const cans = new Map(), can = (seat) => {
    const k = JSON.stringify(seat);
    if (!cans.has(k)) cans.set(k, Boolean(listOf(kept, inputs, { ont: mapAs(inputs, seat), seat })?.on));
    return cans.get(k);
  };
  const all = [{ id: OWNER_ID, name: me.id === OWNER_ID ? me.name ?? "The owner" : "The owner", can: true, seat: OWNER },
    ...(people ?? []).map((p) => { const seat = seatOf(p); return { id: p.id, name: p.name, can: can(seat), seat }; })];
  return [...all.filter((p) => p.id === me.id), ...all.filter((p) => p.id !== me.id)];
}

const many = (rows) => (rows.length === 1 ? rows[0].title : `${n(rows.length)} rows`);

/** What a note's reader could see when it was written or handed on, so one with a figure is not read after that is taken away. */
const sight = (seat) => ({ costs: seat.costs === true, prices: seat.prices === true });

export function workAnswer(inputs, asked, { at, today, me, seat, people = null, ont = null }) {
  if (typeof asked?.list !== "string") return { say: LEFT };
  const setup = inputs?.setup ?? {}, kept = namedLists(inputs?.own).find((o) => nameKey(o.name) === nameKey(asked?.list));
  const list = kept && listOf(kept, inputs, { ont: ont ?? mapAs(inputs, seat), seat });
  if (!list?.on) return { say: LEFT };
  const rows = Array.isArray(asked.rows) ? asked.rows : [], set = asked.set && typeof asked.set === "object" ? asked.set : {}, given = (k) => Object.hasOwn(set, k);
  if (!rows.length) return { say: "Tick the ones it is for first." };
  if (rows.length > MAX_AT_ONCE) return { say: `That is ${n(rows.length)} at once. Take up to ${n(MAX_AT_ONCE)} at a time.` };
  if (given("state") && !(typeof set.state === "string" && Object.hasOwn(STATES, set.state))) return { say: "Say whether it is to do, waiting or done." };
  const due = given("due") ? text(set.due, 10) : "";
  if (due && !realDay(due)) return { say: "Give the day it is due." };
  if (due && due < today) return { say: "That day has passed. Choose today or a later one." };
  const note = given("note") ? text(set.note, MAX_NOTE + 1) : "";
  if (note.length > MAX_NOTE) return { say: `Keep the note under ${MAX_NOTE} letters.` };

  const gives = mayGive(seat), picks = gives || given("who") ? picksOf(kept, inputs, { me, people }) : [];
  let to = null;
  if (given("who") && set.who) {
    to = picks.find((p) => p.id === (set.who === "me" ? me.id : set.who)) ?? null;
    if (!to || (!gives && to.id !== me.id)) return { say: gives ? "They're not on your people any more." : "The owner or a manager gives these out. You can take one yourself." };
    if (!to.can) return { say: `${to.name}'s role doesn't open this list, so they couldn't see it. The owner can change what they see in Settings, under Your people.` };
  }
  const settled = settle(inputs), index = new Map(settled.work.map((e, i) => [JSON.stringify([nameKey(e.list), e.kind, e.key]), i]));
  const here = new Map(list.on.rows.map((r) => [idOf(r.kind, r.key), r])), work = [...settled.work], did = [], done = new Set();
  let behind = false;
  for (const r of rows) {
    const row = here.get(idOf(r?.kind, r?.key));
    if (!row) return { say: GONE, stale: true };
    if (done.has(row)) continue;
    done.add(row);
    const i = index.get(JSON.stringify([nameKey(kept.name), row.kind, row.key])), e = i == null ? null : work[i];
    if ((e?.at ?? "") !== text(r.at, 40)) return { say: `${row.title} was changed since you opened this. Here it is as it stands now.`, stale: true };
    if (!gives && e?.who && e.who !== me.id) return { say: `${e.who_name} has ${row.title}. The owner or a manager can move it.` };
    const next = { who: null, who_name: null, state: "todo", note: "", ...e, list: kept.name, ...(kept.made_at ? { made: kept.made_at } : {}), kind: row.kind, key: row.key, title: row.title, ...(row.sign ? { sign: row.sign } : {}), ...(kept.changed_at ? { v: kept.changed_at } : {}) }, line = {};
    // someone who may not give work out has what they touch
    const whom = given("who") ? to : !gives && !e?.who ? { id: me.id, name: me.name, seat } : undefined;
    if (whom !== undefined && (whom?.id ?? null) !== next.who) {
      line.who = whom?.name ?? null;
      if (whom?.id === me.id) line.self = true;
      next.who = whom?.id ?? null; next.who_name = whom?.name ?? null;
      // a note written for someone else goes with the row, but never a figure to someone a figure is hidden from
      if (whom && !given("note") && next.note && !(whom.seat.costs && whom.seat.prices) && saysFigure(next.note)) { next.note = ""; behind = true; }
    }
    if (given("state") && set.state !== next.state) line.state = next.state = set.state;
    if (given("due") && due !== (next.due ?? "")) { line.due = due || null; if (due) next.due = due; else delete next.due; }
    if (given("note") && note !== next.note) { line.note = note; next.note = note; next.note_by = me.id; }
    if (!Object.keys(line).length) continue;
    if (line.who !== undefined || line.note !== undefined) { const has = whom?.seat ?? (next.who === me.id ? seat : picks.find((p) => p.id === next.who)?.seat); if (has) next.sees = sight(has); else delete next.sees; }
    const kept2 = told(next, { at, by: me.id, name: me.name ?? null, did: line });
    if (i == null) work.push(kept2); else work[i] = kept2;
    did.push({ row, line });
  }
  if (!did.length) return { say: "Nothing changed: it already says that." };
  // no room: what closed longest ago goes first, and never what is still open
  for (const e of work.length > MAX_WORK ? [...work].filter((x) => x.off).sort((a, b) => String(a.off.at).localeCompare(String(b.off.at))).slice(0, work.length - MAX_WORK) : []) work.splice(work.indexOf(e), 1);
  if (work.length > MAX_WORK) return { say: `You have ${n(MAX_WORK)} of these going already. Mark some done, and they close as your files catch up.` };
  const line = did[0].line, what = many(did.map((d) => d.row));
  const said = [line.who !== undefined ? (line.who == null ? `${what}: with nobody now.` : to?.id === me.id || !gives ? `${what}: yours now.` : `${what}: given to ${line.who}.`) : `${what}: kept.`,
    line.state ? `Marked ${STATES[line.state].toLowerCase()}.` : "", behind ? "The old note has a figure in it, so it stayed behind." : ""].filter(Boolean).join(" ");
  const whoOf = (l) => (l.who === undefined ? undefined : to?.id ?? (l.who == null ? null : me.id));
  return { setup: { ...setup, work }, said,
    // the log says what was done and to which rows, never a note's words; a row that changed otherwise than the first says so
    log: { what: "work_set", detail: { list: kept.name, rows: did.map((d) => ({ kind: d.row.kind, key: d.row.key, ...(d.line.who === line.who && d.line.state === line.state ? {} : { did: { who: whoOf(d.line), state: d.line.state } }) })), who: whoOf(line), state: line.state, due: line.due, noted: line.note !== undefined } } };
}

export function release(work, id, { at, by = OWNER_ID, name = null }) {
  if (!(Array.isArray(work) && work.some((e) => e?.who === id))) return null;
  // one already closed keeps the name of who had it, and comes back with nobody
  return work.map((e) => (e?.who === id && e.off ? { ...e, who: null } : e?.who === id ? { ...told(e, { at, by, name, did: { who: null, left: e.who_name } }), who: null, who_name: null } : e));
}

// ── what a person sees of it ──
const readsNote = (e, me, seat) => seat.full || e.note_by === me.id
  || (e.who === me.id && (!saysFigure(e.note) || (seat.costs && seat.prices) || Boolean(e.sees && (seat.costs || !e.sees.costs) && (seat.prices || !e.sees.prices))));
/** An entry as this person may read it. The words of a note in its history are for those who see everything, and whoever wrote them. */
function seenBy(e, { me, seat, today }, setup) {
  return { at: e.at, who: e.who ?? null, name: e.who === me.id ? "You" : e.who_name ?? null, mine: Boolean(e.who) && e.who === me.id, state: e.state, due: e.due ?? null, late: Boolean(open(e) && e.due && e.due < today),
    note: e.note && readsNote(e, me, seat) ? e.note : "", off: e.off ? { day: dayOf(e.off.at, setup), to: e.off.to, changed: Boolean(e.off.changed) } : null,
    log: [...(e.log ?? [])].reverse().map((l) => ({ day: dayOf(l.at, setup), by: l.by === "files" ? "files" : l.by === me.id ? "You" : l.name ?? "The owner", did: { ...l.did, ...("note" in l.did && !seat.full && l.by !== me.id ? { note: null } : {}) } })) };
}
const daysAgo = (day, today) => Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86400000);
const sum = (rows) => Math.round(rows.reduce((s, r) => s + (r.usd ?? 0) * 100, 0)) / 100;

/** What is still open on a list: how many, what they come to, and who has them. */
function totals(on, at) {
  const left = on.rows.filter((r) => open(at(r))), by = new Map();
  for (const r of left) { const e = at(r), k = e?.who ?? ""; const p = by.get(k) ?? by.set(k, { id: e?.who ?? null, name: e?.who_name ?? null, n: 0, waiting: 0, late: 0 }).get(k); p.n += 1; if (e?.state === "waiting") p.waiting += 1; if (e?.late) p.late += 1; }
  return { open: left.length, done: on.rows.length - left.length, ...(on.column ? { column: on.column, usd: sum(left) } : {}), by: [...by.values()].sort((a, b) => (a.id == null) - (b.id == null) || b.n - a.n) };
}
const byRow = (work, name) => { const m = new Map(work.filter((e) => nameKey(e.list) === nameKey(name)).map((e) => [idOf(e.kind, e.key), e])); return (r) => m.get(idOf(r.kind, r.key)) ?? null; };

export function boardOf(inputs, name, ctx) {
  const { me, seat, today, people = null } = ctx, kept = namedLists(inputs?.own).find((o) => nameKey(o.name) === nameKey(name));
  const list = kept && listOf(kept, inputs, { ont: ctx.ont ?? mapAs(inputs, seat), seat });
  if (!list?.on) return null;
  const { work } = settle(inputs), at = byRow(work, kept.name), gives = mayGive(seat), picks = gives ? picksOf(kept, inputs, { me, people }) : [];
  const late = (e) => (e ? { ...e, late: open(e) && e.due && e.due < today } : e), t = totals(list.on, (r) => late(at(r)));
  const can = new Map(picks.map((p) => [p.id, p.can])), titles = new Map(list.on.rows.map((r) => [idOf(r.kind, r.key), r.title]));
  return { list: kept.name, gives, today, me: me.id, picks: picks.map(({ seat: _s, ...p }) => p), ...t, by: t.by.map((p) => (p.id === me.id ? { ...p, name: "You" } : p)),
    row: (kind, key) => {
      const title = titles.get(idOf(kind, key));
      if (title == null) return null;
      const e = at({ kind, key }), s = e ? seenBy(e, ctx, inputs.setup) : { at: "", who: null, name: null, mine: false, state: "todo", due: null, late: false, note: "", off: null, log: [] };
      // someone whose role no longer opens this list, or who left: said on the row, since they can't see it
      return { ...s, kind, key, title, may: gives || !e?.who || e.who === me.id, blind: Boolean(gives && e?.who && can.get(e.who) !== true) };
    },
    closed: work.filter((e) => e.off && nameKey(e.list) === nameKey(kept.name) && daysAgo(dayOf(e.off.at, inputs.setup), today) <= 30).sort((a, b) => String(b.off.at).localeCompare(String(a.off.at))).slice(0, 10)
      .map((e) => ({ ...seenBy(e, ctx, inputs.setup), title: titleOf(e, ctx, inputs), href: businessHref({ thing: e.kind, key: e.key }) })) };
}
/** What a thing that has left its list is called, by this person's own map: the title kept with it was read on the whole one. */
const titleOf = (e, { seat, ont }, inputs) => {
  if (seat.costs && seat.prices) return e.title;
  const map = ont ?? mapAs(inputs, seat), x = Object.hasOwn(map.kinds, e.kind) ? map.get(e.kind, e.key) : null;
  if (x && !e.sign) return called(x._title, x[whoseOf(e.kind, map)]);
  // gone from the files too: called what it was, unless a figure is in that
  const k = map.kinds[e.kind];
  return /[$€£]/.test(e.title) || !k || k.own ? "One that is no longer in the files" : e.title;
};

export function workToday(inputs, ctx) {
  const { me, seat, today } = ctx, { work } = settle(inputs);
  if (!work.length) return null;
  const ont = ctx.ont ?? mapAs(inputs, seat), mine = [], closed = [], lists = [], news = [];
  for (const kept of namedLists(inputs.own)) {
    const here = work.filter((e) => nameKey(e.list) === nameKey(kept.name));
    if (!here.length || (!mayGive(seat) && !here.some((e) => e.who === me.id))) continue;
    const list = listOf(kept, inputs, { ont, seat });
    if (!list?.on) continue;
    const href = businessHref({ tool: kept.name }), at = byRow(here, kept.name), rowHref = (key) => businessHref({ tool: kept.name, selected: key });
    for (const r of list.on.rows) {
      const e = at(r);
      if (e?.who === me.id && open(e)) mine.push({ ...seenBy(e, ctx, inputs.setup), list: kept.name, listHref: href, href: rowHref(r.key), kind: r.kind, key: r.key, title: r.title, usd: r.usd });
    }
    const recent = (day) => daysAgo(day, today) < NEWS_DAYS;
    for (const e of here) if (e.off && e.who === me.id && recent(dayOf(e.off.at, inputs.setup))) closed.push({ title: titleOf(e, { seat, ont }, inputs), list: kept.name, day: dayOf(e.off.at, inputs.setup) });
    if (!mayGive(seat)) continue;
    const late = (e) => (e ? { ...e, late: open(e) && e.due && e.due < today } : e), t = totals(list.on, (r) => late(at(r)));
    lists.push({ name: kept.name, ...(aiSaid(kept) ? { ai: true } : {}), href, ...t, by: t.by.map((p) => (p.id === me.id ? { ...p, name: "You" } : p)) });
    // what others did, and what the files did, since this person last touched the row: the newest first
    for (const e of here) {
      const all = seenBy(e, ctx, inputs.setup).log, mineAt = all.findIndex((l) => l.by === "You"), lines = (mineAt < 0 ? all : all.slice(0, mineAt)).filter((l) => recent(l.day)).slice(0, NEWS_LINES);
      if (lines.length) news.push({ day: lines[0].day, lines, at: e.log.at(-1).at, title: titleOf(e, { seat, ont }, inputs), list: kept.name, href: e.off ? href : rowHref(e.key) });
    }
  }
  if (!mine.length && !closed.length && !lists.length) return null;
  // late first, then by day, what waits on someone else after what can be done now
  mine.sort((a, b) => b.late - a.late || (a.state === "waiting") - (b.state === "waiting") || String(a.due ?? "9").localeCompare(String(b.due ?? "9")) || a.title.localeCompare(b.title));
  return { mine: { total: mine.length, rows: mine.slice(0, MINE).map(({ log: _l, ...r }) => r) }, closed: closed.slice(0, NOTED), lists, news: news.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, NOTED) };
}
