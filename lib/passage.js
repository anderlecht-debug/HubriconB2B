/**
 * What one file did on its way through (docs/build/TOGETHER.md): read, set beside what was there, its names joined, laid
 * on the map, the owner's software worked out again, and what is on Today because of it. Hagen, 2026-12-22: "they see all
 * through our platform how all their data is being worked."
 *
 * Every stage is written by the code that did the work, with its own counts and the time it took, never a second reading
 * of it. The record is one line of the client's own log (hubris_log, what: "file_passed"), so nothing new is stored
 * anywhere and nothing needs a migration. It holds names and counts, never a dollar: a person who may not see a figure
 * is shown this same line with the kinds and lists they may not see left out (seenPassage).
 *
 *   startPassage({ name, tell, clock }) -> p, with one call a stage, in the order the work happens:
 *     p.start()  p.read(got)  p.beside(all, had)  p.laid(ont, before)  p.lists({ moved, lists }, ont, reads)  p.today(gaps, before)  p.record()
 *     reads(name): the kinds of thing on the map a list reads (lib/build_map.js standsOn)
 *     tell(event) is awaited after each, so a page can draw it as it happens
 *   passagesOf(lines)                 the log's lines as records, newest first
 *   seenPassage(record, { ont, seat, listed })   as one person may see it, or null where the file itself is not theirs
 *   leftSaid(got)                     what was left out of a file and why, in words
 *
 * Pure but for the clock it is handed: no storage, no network.
 */
import { daysAhead } from "./last_day.js";

export const PASSED = "file_passed";
/** Names said of one kind, and what the log's line may hold. */
const NAMED = 8, WORDS = 160, PUT = 50;
const V = 1;

/** Where each file's lines go on the map: the kinds made from it, the ones it names first. */
export const LAID = {
  invoices: ["customer", "item", "order", "order_line", "return", "price", "payment"], bills: ["supplier", "supplier_bill", "item"],
  purchase_orders: ["purchase_order", "supplier"], stock_count: ["stock"], receivables: ["payment", "order"], statement: [],
};
/** The day a line of each kind is dated, and whether one dated ahead waits for its day before it is on the map. The rest say no day of their own. */
const DATED = { invoices: ["when", false], bills: ["when", false], purchase_orders: ["ordered", true], stock_count: ["counted", true] };
/** What a person must see for a file to be theirs to look into: the same rule as lib/access.js source(). */
const FILE_NEEDS = { invoices: ["prices"], receivables: ["prices"] };
export const mayOpen = (kind, seat) => (FILE_NEEDS[kind] ?? ["costs"]).every((k) => seat[k]);

const s = (n) => (n === 1 ? "" : "s"), n$ = (n) => n.toLocaleString("en-US");
const cut = (x) => String(x ?? "").slice(0, WORDS);
const LACKS = { bills: "no supplier, date or amount", stock_count: "no product, count or day", purchase_orders: "no supplier or order date" };

export function leftSaid(got) {
  const left = got.read?.left ?? 0;
  return [...(got.notes ?? []), ...(left > 0 ? [`${n$(left)} line${s(left)} with ${LACKS[got.kind] ?? "nothing to keep"} ${left === 1 ? "was" : "were"} left out.`] : [])].map(cut);
}

/** What a line of a picture of one moment is about, so the same thing in two of them is one thing whatever else moved. */
const ABOUT = { stock_count: (r) => [r.code || r.what], purchase_orders: (r) => [r.supplier, r.po || r.ordered, r.code || r.what], receivables: (r) => [r.who, r.invoice] };
/** A count's day is the day of the whole file: on every line, and no change to any of them. */
const DAY_OF = { stock_count: "counted" };

/** The lines of a kind that takes the last one's place, set beside the last: as it was, changed, new, and not in this one. */
function swapped(kind, rows, had) {
  // a line kept comes back with its words in another order, and without the ones that held nothing
  const sig = ({ line, from: _f, marked: _m, ...r }) => JSON.stringify(Object.keys(r).filter((k) => r[k] != null && k !== DAY_OF[kind]).sort().map((k) => [k, r[k]]));
  const about = (r) => JSON.stringify((ABOUT[kind]?.(r) ?? [sig(r)]).map((x) => String(x ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")));
  /** Takes out of both the lines that share a key, one for one, and says how many did. */
  const pair = (news, olds, key) => {
    const was = new Map(); for (const r of olds) was.set(key(r), (was.get(key(r)) ?? 0) + 1);
    const left = news.filter((r) => { const n = was.get(key(r)); if (n) was.set(key(r), n - 1); return !n; });
    const over = olds.filter((r) => { const n = was.get(key(r)); if (n) was.set(key(r), n - 1); return n; });
    return [left, over, news.length - left.length];
  };
  const [fresh, old, here] = pair(rows, had, (r) => about(r) + sig(r)), [added, gone, changed] = pair(fresh, old, about);
  return { added: added.length, changed, here, stay: 0, gone: gone.length, swap: true };
}

/** A stock count from before the one in use: { day, inUse }, or null. The newest day in each is the day it stands for. */
export function olderCount(kind, rows, had) {
  if (kind !== "stock_count" || !had?.length) return null;
  const last = (xs) => xs.reduce((d, r) => (r.counted > d ? r.counted : d), ""), day = last(rows), inUse = last(had);
  return day && day < inUse ? { day, inUse } : null;
}

/**
 * A count with some items counted before the one in use and some after: each item stands on its own newest day. Gives the rows to
 * keep, and how many items stay as the count in use has them. was: that count's file, which those lines still come from.
 */
export function newestCounts(kind, rows, had, was = null) {
  if (kind !== "stock_count" || !had?.length) return { rows, kept: 0 };
  const item = (r) => String(r.code || r.what || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""), group = (xs) => Map.groupBy(xs, item), day = (xs) => xs.reduce((d, r) => (r.counted > d ? r.counted : d), "");
  const mine = group(rows), theirs = group(had), stay = new Set([...mine].filter(([k, xs]) => k && theirs.has(k) && day(xs) && day(xs) < day(theirs.get(k))).map(([k]) => k));
  if (!stay.size) return { rows, kept: 0 };
  let line = Math.max(0, ...rows.map((r) => r.line ?? 0));
  return { rows: [...rows.filter((r) => !stay.has(item(r))), ...[...stay].flatMap((k) => theirs.get(k)).map((r) => ({ ...r, line: ++line, ...(was || r.from ? { from: r.from ?? { file: was, line: r.line } } : {}) }))], kept: stay.size };
}

/** The kinds whose things have a name of their own to say. An order line or a price is named by the two things it joins. */
const SAID = new Set(["customer", "item", "order", "supplier", "purchase_order", "stock"]);
/** Two kinds are the lines of a paper, not the paper: said as lines here, with how many papers they came on. doc: what names the paper. */
export const LINES_OF = {
  supplier_bill: { called: ["Supplier bill line", "Supplier bill lines"], papers: ["bill", "bills"], doc: (x) => x.bill && `${x.supplier}|${x.bill}` },
  purchase_order: { called: ["Purchase order line", "Purchase order lines"], papers: ["order", "orders"], doc: (x) => x.po && `${x.supplier}|${x.po}` },
};
/** What a line is known by from one file to the next: its place in a file is not it, since another file puts another line there. */
const LINED = { order_line: ["account", "order", "code", "item", "date"], supplier_bill: ["supplier", "bill", "code", "item", "date"], purchase_order: ["supplier", "po", "code", "item", "ordered"] };
/** A thing as it stands, to set beside itself. A code found for an item is the item's news, never a change to every line it was ever on, and one that only says its name again is no news at all. */
const same = (x, kind) => JSON.stringify(x, (k, v) => (k === "_cite" || (k === "counted_on" && x._kind === "stock") || (k === "code" && (kind !== "item" || v == null || v === x.item)) ? undefined : v));

/** Each thing of a kind beside the map as it was before the file: which are new, and which were there and now say something else. */
function movedOf(ont, was, kind) {
  const all = ont.things(kind), old = was?.kinds[kind] ? was.things(kind) : [], news = [], touched = [];
  if (!old.length) return { all, news: all, touched };
  // a line's item is the one the map has now, so a file that gives an item its code or its words makes no line of it new
  const says = (x, p) => (p === "code" ? "" : p === "item" ? ont.itemByName(x.code ?? x.item) ?? String(x.code ?? x.item ?? "") : x[p]);
  const by = LINED[kind] ? (x) => JSON.stringify(LINED[kind].map((p) => says(x, p))) : (x) => x._key, had = new Map();
  for (const x of old) {
    // a thing two names were joined into since goes by the one it has now
    const k = LINED[kind] ? by(x) : ont.get(kind, x._key)?._key ?? x._key, is = had.get(k);
    if (is) is.push(x); else had.set(k, [x]);
  }
  // the ones that are as they were first, so of two alike it is the one that changed that is said to have
  const left = [];
  for (const x of all) { const xs = had.get(by(x)), s = xs?.length ? same(x, kind) : null, i = s == null ? -1 : xs.findIndex((y) => same(y, kind) === s); if (i < 0) left.push(x); else xs.splice(i, 1); }
  const rest = [];
  for (const x of left) { const xs = had.get(by(x)); if (xs?.length) { xs.pop(); touched.push(x); } else rest.push(x); }
  // a line whose order, bill or purchase order came again under another day is the line it was, moved: not a new one
  const [who, no, ...what] = LINED[kind] ?? [], undated = (x) => JSON.stringify([who, no, ...what.slice(0, -1)].map((p) => says(x, p))), moved = new Map();
  if (no) for (const x of [...had.values()].flat()) if (x[no]) moved.set(undated(x), [...(moved.get(undated(x)) ?? []), x]);
  for (const x of rest) { const xs = no && x[no] ? moved.get(undated(x)) : null; if (xs?.length) { xs.pop(); touched.push(x); } else news.push(x); }
  return { all, news, touched };
}

/** Names joined on the way, each to the name it ended under: one told apart again since is not said to be joined. */
function followed(pairs, rows) {
  const to = new Map(pairs), now = new Set(rows.map((r) => r.who ?? r.supplier));
  return [...to.keys()].filter((from) => !now.has(from)).map((from) => { let x = to.get(from); for (const seen = new Set([from]); to.has(x) && !now.has(x) && !seen.has(x);) { seen.add(x); x = to.get(x); } return [from, x]; }).filter(([a, b]) => a !== b);
}

/** One kind after a file: how many there are, how many are new and how many it changed, a few of each by name. */
function kindAfter(ont, was, kind) {
  const { all, news, touched } = movedOf(ont, was, kind), lines = LINES_OF[kind], named = (xs) => (SAID.has(kind) ? xs.slice(0, NAMED).map((x) => [x._key, cut(x._title)]) : []);
  if (!all.length) return null;
  // a name that could be two they have is asked about (lib/resolve.js), so it is not counted, as new or at all, until they say
  const either = new Map((["customer", "supplier"].includes(kind) ? ont.proposals : []).filter((p) => p.either && p.kind === kind).map((p) => [p.from, p.either])), asks = all.filter((x) => either.has(x._title)), sure = (xs) => (asks.length ? xs.filter((x) => !asks.includes(x)) : xs);
  const papers = (xs) => { const ids = xs.map(lines.doc); return ids.every(Boolean) ? new Set(ids).size : null; }, docs = lines ? { now: papers(all), news: papers(news), called: lines.papers } : null;
  return { kind, called: lines?.called ?? [ont.kinds[kind].name, ont.kinds[kind].plural], now: sure(all).length, news: sure(news).length, touched: sure(touched).length, names: named(sure(news).length ? sure(news) : sure(touched)), ...(asks.length ? { asks: asks.slice(0, NAMED).map((x) => [cut(x._title), either.get(x._title).map(cut).slice(0, 4)]) } : {}), ...(docs?.now ? { docs } : {}) };
}

export function startPassage({ name, tell = async () => {}, clock = () => performance.now() }) {
  const rec = { v: V, kind: null, name: cut(name), first: true, read: null, beside: null, joined: null, map: null, lists: null, today: null };
  let last = clock(), spelled = [], sent = [], rows = [], had = [], kind = null;
  const took = () => { const t = clock(), ms = Math.max(0, Math.round(t - last)); last = t; return ms; };
  const say = async (stage) => { await tell({ stage, kind: rec.kind, first: rec.first, ...(rec.began == null ? {} : { began: rec.began }), ...rec[stage] }); last = clock(); };
  const stages = {
    /** Told first, and again if a save by someone else at the same moment has this one worked out afresh. */
    async start() { await tell({ stage: "start", name: rec.name }); last = clock(); },
    async read(got) {
      rec.kind = kind = got.kind;
      spelled = got.read?.spelled ?? []; sent = got.rows;
      const heads = got.read?.headings ?? [], unread = [...new Set(heads.filter(([k]) => !k).map(([, h]) => cut(h)))];
      rec.read = { lines: got.rows.length, saw: Math.max(got.rows.length, got.read?.saw ?? 0), cols: heads.filter(([k]) => k).slice(0, 14), unread: unread.slice(0, 30), ...(unread.length > 30 ? { unreadMore: unread.length - 30 } : {}), ...(got.read?.numbers?.length ? { numbers: got.read.numbers.map(cut).slice(0, 5) } : {}), left: leftSaid(got).slice(0, 8), ms: took() };
      await say("read");
    },
    /** all: lib/file_history.js addFile's answer; before: the lines of this kind there were, or null; called: the name of the file they came in. */
    async beside(all, before, called = null, kept = 0, told = []) {
      rows = all.rows; had = before ?? []; rec.first = !had.length;
      const d = all.did ?? (rec.first ? { added: rows.length, changed: 0, here: 0, stay: 0 } : swapped(kind, rows, had));
      const { spelled: more, put, also, older: _older, unsure: _unsure, out, came, twice: _twice, ...counts } = d;
      const short = (xs) => xs.slice(0, PUT).map(({ who, what, day, cents }) => ({ ...(who ? { who: cut(who) } : {}), what: cut(what), day, cents }));
      // each line put right, as it was and as it is, and what this file showed of lines sent before it
      const named = [...(put ?? []), ...(also?.put ?? [])].map((x) => ({ who: cut(x.who), what: cut(x.what), ...(x.no ? { no: cut(x.no) } : {}), day: x.day, wasDay: x.wasDay, cents: x.cents, wasCents: x.wasCents }));
      spelled = followed([...spelled, ...told, ...(more ?? [])], rows);
      rec.beside = { ...counts, had: had.length, now: rows.length, first: rec.first, ...(d.swap && called ? { was: cut(called) } : {}), ...(kept ? { kept } : {}), ...(named.length ? { put: named.slice(0, PUT), ...(named.length > PUT ? { putMore: named.length - PUT } : {}) } : {}), ...(out?.length ? { out: short(out), outN: out.length, came: short(came ?? []) } : {}), ...(also?.back.length ? { apart: also.back.slice(0, PUT).map((x) => ({ who: cut(x.who), what: cut(x.what), cents: x.cents, wasCents: x.wasCents })) } : {}), ms: took() };
      await say("beside");
    },
    /**
     * The map as it was built from these lines, beside the map as it was before them (before(day), read as of the same day, so
     * only what the file moved is different; null where nothing had come in yet): what was joined on it, then the things on it.
     */
    async laid(ont, before = null) {
      const was = typeof before === "function" ? before(ont.asOf) : before;
      rec.began = !was;
      const of = kind === "invoices" ? "customer" : "supplier", seen = new Set(), known = new Set((was?.joined ?? []).map((j) => `${j.kind}|${j.from}|${j.to}`));   // joined before this file came
      const pairs = [...spelled.map(([from, to]) => ({ kind: of, from, to })), ...(["invoices", "bills"].includes(kind) ? ont.joined.filter((j) => !known.has(`${j.kind}|${j.from}|${j.to}`)) : []).map((j) => ({ kind: j.kind, from: j.from, to: j.to }))]
        .filter((p) => { const k = `${p.kind}|${p.from}|${p.to}`; return p.from !== p.to && !seen.has(k) && seen.add(k); });
      const ms = took();
      rec.joined = { n: pairs.length, names: pairs.slice(0, NAMED).map((p) => [p.kind, cut(p.from), cut(p.to)]), ms };
      await say("joined");
      const kinds = (LAID[kind] ?? []).map((k) => kindAfter(ont, was, k)).filter(Boolean), have = new Set(kinds.map((k) => k.kind));
      const links = kinds.length ? ont.describe().links.filter((l) => l.pairs && have.has(l.from) && have.has(l.to)).map((l) => [l.from, l.to, l.pairs, cut(l.says)]) : [];
      const [on, waits] = DATED[kind] ?? [], ahead = on ? daysAhead(sent.map((r) => r[on]).filter(Boolean), ont.day, waits) : [];
      rec.map = { kinds, links, ...(ahead.length ? { ahead: { n: ahead.length, from: ahead[0], to: ahead.at(-1), waits } } : {}), ms: took() };
      await say("map");
    },
    /** What Hubris's own pass said: moved is lib/list_moves.js changesSince's answer, lists Argo's state of each (lib/argo.js). */
    async lists({ moved = null, lists = [], soft = 0 } = {}, ont = null, reads = () => []) {
      const by = new Map((moved?.lists ?? []).map((l) => [l.name, l]));
      const title = (id) => { const i = id.indexOf(":"), k = id.slice(0, i); return ont && Object.hasOwn(ont.kinds, k) ? ont.get(k, id.slice(i + 1))?._title ?? id.slice(i + 1) : id.slice(i + 1); };
      // a credit not used yet is followed with the open invoices (lib/list_moves.js) and is no row of their list: counted, the screen would say more came on than stand there
      const credits = new Set((ont?.back?.("order") ?? []).map((x) => `order:${x._key}`)), seen = ([id]) => !credits.has(id);
      rec.lists = { of: lists.length, ...(soft ? { soft } : {}), rows: lists.map((l) => {
        const all = by.get(l.name), m = all && !all.long ? { ...all, on: all.on.filter(seen), off: all.off.filter((id) => seen([id])), changed: all.changed?.filter(seen) } : all, out = { name: cut(l.name), ...(l.ai ? { ai: true } : {}), state: l.state, n: l.total, reads: reads(l.name), ...(l.why ? { why: cut(l.why) } : {}) };
        if (!m) return { ...out, on: 0, off: 0, names: [] };
        if (m.long) return { ...out, on: null, off: null, names: [] };
        const changed = m.start ? [] : m.changed ?? [];
        return { ...out, ...(m.start ? { start: true } : {}), on: m.start ? 0 : m.on.length, off: m.off.length, ...(changed.length ? { changed: changed.length } : {}), names: (m.start ? [] : m.on.length ? m.on : changed).slice(0, NAMED).map(([id, t]) => [id, cut(t)]), gone: m.off.slice(0, NAMED).map((id) => [id, cut(title(id))]) };
      }), ms: took() };
      await say("lists");
    },
    /** gaps: the lists kept by hand now (lib/gaps_now.js); all: how many it counts, where that is more than are named; later: one Today keeps behind its first few, which a record before 2026-12-30 left out (whole), so against such a one it is never said to be new; before: the last file's record, to say which of them are new since. */
    async today(gaps, before = null, all = null) {
      const had = before?.today ? byHandOnly(before.today) : null, was = had ? new Set(had.gaps.map(([id]) => id)) : null;
      const now = (gaps ?? []).map((g) => [g.id, cut(g.title), was ? !was.has(g.id) && (!g.later || Boolean(before.today.whole)) : null, g.on ? [g.on.thing, g.on.key] : null, [...new Set((g.touches ?? []).map((t) => t.thing))], g.built ?? null]);
      const here = new Set(now.map(([id]) => id));
      rec.today = { gaps: now, gone: was ? had.gaps.filter(([id]) => !here.has(id)).map(([id, t]) => [id, t]) : [], ...(all > now.length ? { all } : {}), whole: true, ms: took() };
      await say("today");
    },
  };
  // the picture never costs anyone their file: a stage that can't be said is left out, and the work goes on
  const safe = (name) => async (...args) => { try { await stages[name](...args); } catch (err) { console.error(`passage: ${name}: ${err?.message ?? err}`); } };
  return { ...Object.fromEntries(Object.keys(stages).map((k) => [k, safe(k)])), record: () => rec };
}

/** The newest file followed, out of the recent log a screen already reads: { at, kind, name }, or null. */
export const lastPassed = (log) => { const l = (log ?? []).filter((x) => x.what === PASSED && x.detail?.v === V).at(-1); return l ? { at: l.at, kind: l.detail.kind, name: l.detail.name } : null; };

/** The log's lines as records, newest first. One an older release wrote another way is left out. */
export const passagesOf = (lines) => (lines ?? []).filter((l) => l.what === PASSED && l.detail?.v === V && l.detail.read).map((l) => ({ ...l.detail, at: l.at, by: l.detail.by ?? null })).sort((a, b) => (a.at < b.at ? 1 : -1));

/** What a record says of Today, with only the lists kept by hand in it: one from before 2026-12-31 names quiet customers and late payers, which no screen says any more. */
const byHandOnly = (t) => { const mine = (xs) => (xs ?? []).filter(([id]) => String(id).startsWith("hand:")), gaps = mine(t.gaps), { all: _, ...rest } = t; return { ...rest, gaps, gone: mine(t.gone) }; };
/**
 * One record as one person may see it: a file whose lines are all prices or all costs only with a seat that sees them, a
 * kind that is held back left out, a list only where they may open it (listed(name)), and Today's gaps a full seat's alone.
 */
export function seenPassage(rec, { ont, seat, listed = () => true }) {
  if (!mayOpen(rec.kind, seat)) return null;
  if (seat.full) return rec.today ? { ...rec, today: byHandOnly(rec.today) } : rec;
  const hides = (k) => !ont || !Object.hasOwn(ont.kinds, k) || Boolean(ont.hides?.(k)), names = (rec.joined?.names ?? []).filter(([k]) => !hides(k));
  // a row on a list is named by the thing it is about: where the kind is held back, so is the name
  const open = (ids) => (ids ?? []).filter(([id]) => !hides(String(id).split(":")[0]));
  return { ...rec,
    read: rec.read && { ...rec.read, left: rec.read.left.filter((w) => !/[$€£]/.test(w)) },
    joined: rec.joined && { ...rec.joined, names, n: names.length === rec.joined.names.length ? rec.joined.n : names.length },
    map: rec.map && { ...rec.map, kinds: rec.map.kinds.filter((k) => !hides(k.kind)), links: rec.map.links.filter(([a, b]) => !hides(a) && !hides(b)) },
    lists: rec.lists && ((rows) => ({ ...rec.lists, of: rows.length, rows }))(rec.lists.rows.filter((l) => listed(l.name)).map((l) => ({ ...l, reads: l.reads.filter((k) => !hides(k)), names: open(l.names), ...(l.gone ? { gone: open(l.gone) } : {}) }))),
    today: null };
}
