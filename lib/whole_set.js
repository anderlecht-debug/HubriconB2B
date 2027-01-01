/**
 * An export with no invoice numbers is taken only as every sale at once (docs/build/ONTOLOGY.md, "A file with no numbers").
 * With no number to go by, a sale that was changed and moved to another day looks just like a new one, so such a file is never
 * joined to the sales sent before it. The same holds where the sales held have no numbers and the file has:
 *
 *   the first file            is added like any other
 *   one that starts on or before the first day held and ends on or after the last       is asked about, once each time, and one press
 *                             puts it in place of all of them. Taking the file out brings back what was there
 *   any other                 is not added and nothing changes. They are told what to send, with the days
 *
 * An export of everything can start later than what is held, where the first sale was moved or voided since. Sent again after
 * they were told, one that covers most of what is held is asked about like a whole one, and the question says where it stops short.
 *
 * A line the file has just as it was keeps its place, and so its key on the map: what the owner wrote on it stays. So does
 * the only line of that customer, day and item at another figure. The lines that go are kept, out of every sum, on the file's first line.
 *
 *   setOf(had, fresh, { today, told, beside }) -> null | { ask: true, late? } | { away: { from, to }, near?, ... }      null: joined line by
 *             line, as files with numbers are. told: they were told of this file before. beside: a connection's lines stand there too
 *   replaced(before, got) -> what addFile gives (lib/file_history.js), the file in place of all: { name, rows, note, did }
 *   setAsk(had, fresh, set, lost) -> { say, lines }      the question. lost: keptOn's
 *   setAway(name, set) -> why it wasn't added, and what to send
 *   keptOn(was, now, inputs) -> [title]      what the owner wrote or built on that goes with the sales that go. was, now: the two maps
 *   mixedFiles(rows) -> how many files these sales came in, where they have no numbers and came in more than one, else 0
 *   mixedSaid(inputs) -> that they may be counted twice, "" where they came in one
 * Pure.
 */
import { businessKey, onceEach, oneSpelling } from "./importer.js";
import { lastDay } from "./last_day.js";
import { again, lastOf, said as firstTrail } from "./file_trail.js";

const NAMED = 4;
const fold = (s) => String(s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const n$ = (n) => n.toLocaleString("en-US"), s = (n, one) => `${n$(n)} ${one}${n === 1 ? "" : "s"}`;
const usd = (c) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dayOf = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const numbered = (rows) => rows.some((r) => r.invoice);
/** From the first day to the last one reached: one typed for next year is not a day a whole export has to run to (lib/last_day.js). */
const spanOf = (rows, today) => [rows.reduce((a, r) => (!a || r.when < a ? r.when : a), ""), lastDay(rows, today || null)];
/** One sale: its number, or one customer's lines of one day. */
const saleOf = (r) => (r.invoice ? `${businessKey(r.who)}|#${fold(r.invoice)}` : `${businessKey(r.who)}|${r.when}`);
const sales = (rows) => new Set(rows.map(saleOf)).size;
const pays = (rows) => rows.some((r) => r.paid || r.owing != null);

export function setOf(had, fresh, { today = "", told = false, beside = false } = {}) {
  if (!fresh?.length || (!had?.length && !beside)) return null;
  const no = numbered(fresh), was = beside || numbered(had);
  if (no && was) return null;
  const [from, to] = spanOf(fresh, today), [first, last] = had?.length ? spanOf(had, today) : [from, to], most = (xs) => xs.filter(Boolean).sort();
  const away = { away: { from: most([first, from])[0], to: most([last, to, today]).at(-1) }, no, was, beside };
  if (beside) return away;
  if (from <= first && to >= last) return { ask: true, no, was };
  const outside = had.filter((r) => r.when < from || r.when > to).length, near = outside * 2 < had.length;
  return near && told ? { ask: true, no, was, late: { from, to, first, last } } : { ...away, near };
}

/** Each line of the file with the line held that it is: just as it was, or the only one of its customer, day and item. */
function matched(old, fresh) {
  const folded = onceEach(fold), keyed = onceEach(businessKey), to = new Map(), used = new Set(), at = (r) => `${keyed(r.who)}|${r.when}`;
  const pass = (key, only) => {
    const by = new Map(), mine = new Map();
    old.forEach((r, i) => { const k = used.has(i) ? null : key(r); if (k) (by.get(k) ?? by.set(k, []).get(k)).push(i); });
    if (only) fresh.forEach((r, j) => { const k = to.has(j) ? null : key(r); if (k) mine.set(k, (mine.get(k) ?? 0) + 1); });
    fresh.forEach((r, j) => {
      const k = to.has(j) ? null : key(r), list = k && by.get(k);
      if (!list?.length || (only && (list.length > 1 || mine.get(k) > 1))) return;
      const [i] = list.splice(Math.max(0, list.findIndex((x) => (old[x].paid ?? "") === (r.paid ?? ""))), 1);
      to.set(j, i); used.add(i);
    });
  };
  const words = (r) => folded(r.what), code = (r) => folded(r.code);
  pass((r) => `${at(r)}|${words(r)}|${code(r)}|${r.qty ?? ""}|${r.cents}`);
  pass((r) => words(r) && `${at(r)}|${words(r)}|${r.qty ?? ""}|${r.cents}`);
  pass((r) => code(r) && `${at(r)}|${code(r)}|${r.qty ?? ""}|${r.cents}`);
  const same = new Map(to);
  pass((r) => words(r) && `${at(r)}|${words(r)}`, true);
  pass((r) => code(r) && `${at(r)}|${code(r)}`, true);
  return { same, place: new Map([...to].filter(([j]) => !same.has(j))) };
}

const unmarked = ({ last: _last, ...r }) => (r.out?.some((o) => o.last) ? { ...r, out: r.out.map(({ last: _was, ...o }) => o) } : r);
const PAID = ["paid", "paidAhead", "owing"];
export function replaced(before, got) {
  const old = before.rows, fresh = got.rows, name = got.name, { same, place } = matched(old, fresh), paid = pays(fresh), n = got.n ?? 0;
  const after = old.reduce((m, r) => Math.max(m, r.line ?? 0), 0), first = fresh.reduce((m, r, j) => (r.line < fresh[m].line ? j : m), 0);
  const about = (j) => (j === first ? { name, set: 1 } : null), rows = [];
  fresh.forEach((r, j) => {
    const from = { file: name, line: r.line, whole: 1 }, i = same.get(j);
    if (i == null) {
      const o = old[place.get(j)], row = { ...r, line: o?.line ?? after + r.line, from, last: "new" };
      if (!paid && o?.paid) row.paid = o.paid;   // the file has no paid days, so what is known of that sale stays
      rows.push(n ? { ...row, h: firstTrail(r, row, n, about(j)) } : row);
      return;
    }
    // the line as it was, told by the file's own number or by none, and paid as the file has it where it says who paid
    const o = old[i], row = { ...unmarked(o), from };
    for (const k of ["invoice", "marked", ...(paid ? PAID : [])]) if (r[k] == null) delete row[k]; else row[k] = r[k];
    for (const [k, v] of Object.entries(r)) if (k !== "line" && v != null && (row[k] == null || k === "due")) row[k] = v;
    rows.push(row);
  });
  const spelled = [];
  oneSpelling(rows, "who", spelled, old.map((r) => r.who));
  const kept = new Set(same.values()), gone = old.filter((_r, i) => !kept.has(i)).map(unmarked);
  if (gone.length) rows[first].out = [...(rows[first].out ?? []), ...gone];
  // what the file did is marked on each line it touched, so taking it out puts every one back (lib/file_history.js takeOut)
  for (const [j, i] of same) {
    const was = old[i], row = rows[j], had = {};
    for (const k of new Set([...Object.keys(row), ...Object.keys(was)])) if (k !== "h" && k !== "last" && row[k] !== was[k]) had[k] = was[k] ?? null;
    row.last = had;
    if (n) row.h = again(row, was, fresh[j], n, about(j));
  }
  rows.sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : a.line - b.line));
  const lines = (r) => ({ who: r.who, what: r.what, day: r.when, cents: r.cents }), whos = new Set(gone.map((r) => r.who)), news = rows.filter((r) => r.last === "new");
  const set = { in: sales(fresh), out: sales(old) };
  return { name, rows, note: `It took the place of the sales you sent before: ${s(set.in, "sale")} now, where you had ${n$(set.out)}. Take it out and they are back.`,
    did: { added: news.length, changed: 0, here: same.size, stay: 0, spelled, set, ...(gone.length ? { out: gone.map(lines), came: news.filter((r) => whos.has(r.who)).map(lines) } : {}) } };
}
/** Would it change anything at all? The file sent again just as it was has nothing to ask. */
export const nothingNew = (all) => !all.did.added && !all.did.out && all.rows.every((r) => Object.keys(r.last).every((k) => k === "from"));

export function setAsk(had, fresh, { no, late = null }, lost = []) {
  const { same } = matched(had, fresh), kept = new Set(same.values()), total = (xs) => xs.reduce((t, r) => t + r.cents, 0);
  const out = Map.groupBy(had.filter((_r, i) => !kept.has(i)), saleOf), at = (r) => `${businessKey(r.who)}|${r.when}`, theirs = Map.groupBy(fresh, at), ours = Map.groupBy(had, at);
  // by customer, day and amount, with what the file says of that customer on that day where it says anything
  const one = ([r]) => { const a = total(ours.get(at(r))), b = theirs.get(at(r)); return `${r.who}, ${usd(a)} on ${dayOf(r.when)}${!b ? "" : total(b) === a ? " (other items in the file)" : ` (${usd(total(b))} in the file)`}`; };
  const names = [...new Set([...out.values()].map(one))], several = (xs) => `${xs.slice(0, NAMED).join("; ")}${xs.length > NAMED ? `; and ${n$(xs.length - NAMED)} more` : ""}`;
  const paid = pays(fresh) ? sales([...same].filter(([j, i]) => had[i].paid && !fresh[j].paid).map(([, i]) => had[i])) : 0;
  const voids = had.filter((r) => !r.cents && (r.void || r.qty === 0) && theirs.get(at(r))?.some((x) => x.cents && (fold(x.what) === fold(r.what) || (r.code && fold(x.code) === fold(r.code)))));
  return {
    say: `${no ? "The sales you already sent have no invoice numbers, so Hubris can't match this file to them." : "This file has no invoice numbers, so Hubris can't match it to the sales you already sent."} Use it in place of all of them?`,
    lines: [
      `${s(sales(fresh), "sale")} ${sales(fresh) === 1 ? "goes" : "go"} in, and the ${n$(sales(had))} you have now ${sales(had) === 1 ? "goes" : "go"} out.`,
      late ? `This file runs from ${dayOf(late.from)} to ${dayOf(late.to)}. What you have runs from ${dayOf(late.first)} to ${dayOf(late.last)}.` : "",
      names.length ? `You have ${names.length === 1 ? "one that is" : `${n$(names.length)} that are`} not in the file as you have ${names.length === 1 ? "it" : "them"}: ${several(names)}.` : "Every sale you have is in it.",
      paid ? `${s(paid, "sale")} you have as paid ${paid === 1 ? "is" : "are"} not paid in this file.` : "",
      voids.length ? `You said ${voids.length === 1 ? "this was" : "these were"} voided, and ${voids.length === 1 ? "it counts" : "they count"} again: ${several([...new Set(voids.map((r) => `${r.who}, ${r.what} on ${dayOf(r.when)}`))])}.` : "",
      lost.length ? `What you added to ${lost.length === 1 ? "this" : "these"} no longer shows, since ${lost.length === 1 ? "it goes" : "they go"}: ${several(lost)}.` : "",
      "Taking the file out again brings everything back.",
    ].filter(Boolean),
  };
}

const ran = ({ from, to }) => `every sale from ${dayOf(from)} to ${dayOf(to)}`;
/** What to send, by which of the two has no numbers. */
export const toSend = ({ away, no, was, beside }, it = "it") => (beside ? `Export ${it} again with the invoice number column in ${it}, and drop ${it} in.`
  : no ? `Send ${ran(away)} in one file, with the invoice numbers in it. After that you can send only the new ones.`
  : was ? `Export ${it} again with the invoice number column in ${it}, or send ${ran(away)} in one file.`
  : `Send ${ran(away)} in one file. With the invoice number column in it, you can send only the new ones after that.`);
export const awayWhy = ({ no, beside }, it = "This file") => (no ? "The sales you already sent have no invoice numbers, so Hubris can't tell which of these you have." : `${it} no invoice numbers, so Hubris can't tell which of ${/^They/.test(it) ? "their" : "its"} sales you already have${beside ? " from your connection" : ""}.`);
export const setAway = (name, set, but = "") => `${name} wasn't added${but ? "" : ", and nothing changed"}. ${awayWhy(set, "It has")} ${toSend(set)}${set.near ? " If this file is every sale already, drop it in again." : ""}${but ? ` ${but}` : ""}`;

export function mixedFiles(rows) {
  const mine = (rows ?? []).filter((r) => !r.src && !r.paper && !r.made);
  if (!mine.some((r) => r.from && !r.from.whole) || numbered(mine)) return 0;
  return new Set(mine.map((r) => (r.from && !r.from.whole ? r.from.file : ""))).size;
}
/** The days to send whole, of the sales as they stand. */
export const wholeDays = (rows, today = "") => { const [from, to] = spanOf((rows ?? []).filter((r) => !r.src && !r.paper && !r.made), today); return { from, to: today > to ? today : to }; };
export const mixedSaid = (inputs) => { const n = mixedFiles(inputs?.rows); return n > 1 ? `Your sales came in ${n} files with no invoice numbers, so one changed since may be counted twice.` : ""; };

const THINGS = ["order", "order_line", "payment", "customer", "item"];
/** What of the setup is not the owner's own word on a thing. */
const NOT = new Set(["last_files", "files_sent", "files_out", "drop", "last_sent", "waiting", "numbers", "pictures", "pairs", "bill_pairs", "discovery", "ai_answers", "ai_refused", "steps", "right", "gaps", "resolve"]);
export function keptOn(was, now, { setup = {}, own = [] } = {}) {
  const gone = new Map(), names = new Map();
  for (const kind of THINGS) for (const t of was.things(kind)) if (!now.get(kind, t._key)) {
    gone.set(`${kind}|${t._key}`, t);
    if (kind === "customer" || kind === "item") names.set(fold(t._title), t);
    if (kind === "order") names.set(`#${fold(t._title)}`, t);
  }
  const found = new Map(), hit = (t) => { if (t) found.set(t, `${t._title}${t.account && !String(t._title).includes(t.account) ? ` for ${t.account}` : ""}`); };
  if (!gone.size) return [];
  const walk = (x, name) => {
    if (typeof x === "string") { hit(names.get(["order", "paper"].includes(name) ? `#${fold(x)}` : fold(x))); return; }
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x)) { for (const y of x) walk(y, name); return; }
    if (x.key != null) for (const kind of [x.kind, x.of, x.thing]) if (typeof kind === "string") hit(gone.get(`${kind}|${x.key}`));
    for (const [k, v] of Object.entries(x)) walk(v, k);
  };
  walk(Object.fromEntries(Object.entries(setup ?? {}).filter(([k]) => !NOT.has(k))), "");
  walk(own, "");
  return [...new Set(found.values())];
}
