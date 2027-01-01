/**
 * Where work waits (docs/build/ONTOLOGY.md, "Where work waits"): each step the owner's own things pass through, how
 * many wait in it now, how long it usually takes, and the ones that have waited past anything usual for them.
 *
 *   flowOf(ont, of?, { sees })            the steps: [{ step, waiting, worth, usual, held, stuck, ... }], for all of the
 *                                         business or for { thing: "customer" | "supplier", key }
 *   stuckSaid(step, s)                    one customer's or supplier's waiting work, in plain sentences
 *   flowCard(ont, of, { href, sees, shownAbove })   the card, or "" where there is nothing to say; shownAbove: the steps whose
 *                                         things the page already has in a table of their own, so they are not named twice
 *
 * sees(kind, property) says whether this person may see a figure (lib/access.js); the rest is read on the whole map, so
 * a credit is still known for one with its dollars held back.
 *
 * "Usual" counts what is still waiting too. A step measured only on what has finished looks quicker than it is, since
 * the slowest are the ones not finished yet (the Kaplan-Meier estimate). Each thing is held to its own customer's or
 * supplier's usual where they have enough behind them, else to the step's, and never called late before its due date. The
 * longest wait is said whether or not it is past anything, and so is one customer who holds a third of the money.
 *
 * An office does not mark everything. What was never marked reads the same as what never happened, so three signs of it
 * are said apart and not called late: weeks when many were never marked, a customer with nothing marked at all, and,
 * where it happens often, one that later ones have overtaken. And one is called late only by how long it had waited on the
 * last day anything was marked, never by today: a stale file is not a stall. scripts/trial/flow_bench.mjs measures how soon a real stall is said and
 * how often one is said that is not there.
 *
 * How long each has waited is counted to the last day in the files (ont.asOf), as every other screen counts a wait. How many are past due goes
 * by the last day they are known to be unpaid (days_past_due, lib/model.js), and where a list of open invoices ends before the sales do, so does the wait to be paid. A customer is held to how they pay lately: where their last few came in well under
 * what they once took, the old way no longer excuses a late one. One with too few paid to have a usual is held to the due day on the invoice, never to how
 * slowly other customers pay. A customer with invoices past due is held to how they paid before the oldest
 * of those was sent (beforeSpell), so paying two of them late doesn't excuse the rest, and Today then says "before these". Otherwise one customer's
 * usual is the figure on its own page (days_to_pay, lead_days). Where the marks stop earlier the card says so.
 *
 * Pure: no clock, no storage, no network.
 */
import { dayShort } from "./day_said.js";
import { invoicesOf, isCovered } from "./past_due.js";
import { paidAhead } from "./model.js";

export const T = { year: 365, own: 5, all: 12, most: 0.9, over: 1.25, least: 7, unknown: 2, marks: 10, quiet: 14, block: 28, dark: 0.6, parties: 3, never: 3, passed: 4, skips: 0.02,
  ripe: 84, before: 280, lately: 8, spell: 180, slow: 0.15, times: 2.5, longer: 0.1, holds: 1 / 3 };

const DAY = 86400000;
const dayNo = (iso) => (iso ? Math.floor(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY) : NaN);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** As lib/model.js reads days_to_pay: the middle of the last six paid. */
const middle = (xs) => { const s = [...xs].sort((a, b) => a - b), n = s.length >> 1; return Math.round(s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2); };
const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

/**
 * Each step: the kind of thing, from which day to which, who it waits on, and what it is worth. due: the step has no
 * usual, only a promised day (a job is late once its day has passed). marks: its days come from a file that is only as
 * fresh as the last one marked; the others are entered in Hubris or read off the invoices.
 */
const orderDay = (link) => (x, ont) => ont.linked(x, link)[0]?.date ?? null;
export const STEPS = {
  paid: { kind: "order", of: "customer", who: (x) => x.account, from: (x) => x.date, to: (x) => x.paid, by: (x) => x.due, late: (x) => x.days_past_due > 0, worth: "left_usd", no: (x) => x.order, marks: true,
    // one settled with no day given is neither waiting nor a wait to learn from, nor is one their unused credits cover
    skip: (x, ont) => x.open == null || isCovered(x, ont) || (x.open === false && !x.paid) || !(x.total_usd == null || x.total_usd > 0), usual: "days_to_pay", title: "Invoices to be paid", one: "invoice", began: "sent", does: "pays", all: "of your invoices are paid", mark: "marked paid", old: "paid and not marked" },
  arrived: { kind: "purchase_order", of: "supplier", who: (x) => x.supplier, from: (x) => x.ordered, to: (x) => x.received, no: (x) => x.po, group: true, marks: true,
    // arrived by its bill alone (lib/came.js): neither waiting nor a wait to learn from
    skip: (x) => (x.received ? x.lead_days == null : x.open === false),
    // the day the owner was told it is coming (lib/order_marks.js): not late until then, and late the day after
    told: (x) => x.expected,
    usual: "lead_days", title: "Purchase orders to arrive", one: "purchase order", began: "sent", does: "delivers", all: "of your purchase orders arrive", mark: "marked in", old: "in and not marked, or cancelled" },
  decided: { kind: "quote", of: "customer", who: (x) => x.account, from: (x) => x.date, to: (x) => (x.status === "open" || !x.status ? null : x.decided), skip: (x) => x.status && x.status !== "open" && !x.decided, worth: "total_usd", no: (x) => x.quote,
    title: "Quotes to be answered", one: "quote", began: "given", does: "answers", all: "of your quotes are answered", mark: "marked won or lost", old: "answered and not marked" },
  ordered: { kind: "quote", of: "customer", who: (x) => x.account, from: (x) => x.decided, to: orderDay("became"), worth: "total_usd", no: (x) => x.quote, skip: (x) => x.status !== "won",
    title: "Won quotes with no order yet", one: "quote", began: "won", does: "orders", all: "of your won quotes become an order", mark: "linked to an order", old: "ordered and not linked" },
  made: { kind: "job", of: "customer", who: (x) => x.account, from: (x) => x.due, to: (x, ont) => x.done ?? orderDay("invoiced_on")(x, ont), worth: "price_usd", no: (x) => x.job, due: true, skip: (x, ont) => x.status === "done" && !x.done && !orderDay("invoiced_on")(x, ont),
    title: "Jobs to finish", one: "job", began: "due", mark: "marked done", old: "done and not marked" },
  invoiced: { kind: "job", of: "customer", who: (x) => x.account, from: (x) => x.done, to: orderDay("invoiced_on"), worth: "price_usd", no: (x) => x.job,
    title: "Finished jobs to invoice", one: "job", began: "finished", all: "of your finished jobs are invoiced", mark: "linked to an invoice", old: "invoiced and not linked" },
};

/**
 * How many days pass before a share of these are done, the ones still waiting counted for as long as they have waited:
 * null where too few have finished to say.
 */
export function within(xs, share) {
  const ds = [...xs].sort((a, b) => a.days - b.days || (a.done ? -1 : 1));
  let left = 1, at = ds.length;
  for (const x of ds) {
    if (x.done) { left *= 1 - 1 / at; if (left <= 1 - share + 1e-9) return x.days; }
    at -= 1;
  }
  return null;
}

const kept = new WeakMap();
function all(ont) {
  if (!kept.has(ont)) kept.set(ont, Object.keys(STEPS).map((k) => ofStep(ont, k)).filter(Boolean));
  return kept.get(ont);
}

function ofStep(ont, step) {
  const s = STEPS[step], today = dayNo(step === "paid" && ont.dueTo < ont.asOf ? ont.dueTo : ont.asOf), ahead = s.kind === "order" ? Infinity : today + paidAhead(ont.things("order").map((x) => x.date));   // an order's paid day is one believed already (lib/paid_day.js)
  let list = [];
  for (const x of step === "paid" ? invoicesOf(ont) : ont.things(s.kind)) {
    if (s.skip?.(x, ont)) continue;
    const from = dayNo(s.from(x)), at = dayNo(s.to(x, ont)), name = s.who(x), who = name == null || !String(name).trim() ? null : ont.same(s.of, name);
    if (!Number.isFinite(from) || who == null) continue;
    // a day still to come is one promised, or a slip of the pen: not done yet
    const to = Number.isFinite(at) && !(at > ahead) ? at : null, by = dayNo(s.by?.(x)), worth = s.worth ? x[s.worth] : null;
    list.push({ key: x._key, kind: s.kind, no: String(s.no(x) ?? "").trim() || null, who, name: ont.get(s.of, who)?._title ?? name, known: ont.get(s.of, who) != null, from, to, by: Number.isFinite(by) ? by : null, late: Boolean(s.late?.(x)), worth: Number.isFinite(worth) ? worth : null, lines: 1, left: to == null ? 1 : 0, told: to == null && s.told?.(x) ? dayNo(s.told(x)) : null });
  }
  if (!list.length || !Number.isFinite(today)) return null;
  // a purchase order is one thing, however many lines it has, and it waits until the last of them is in
  if (s.group) {
    const by = new Map();
    for (const x of list) {
      const k = x.no == null ? x.key : `${x.who}\u0000${x.no}`, o = by.get(k);
      if (!o) { by.set(k, { ...x }); continue; }
      if (!o.left && x.left) { o.key = x.key; o.told = x.told; }
      // every line still to come has a day given, or the order is judged by its supplier's usual
      else if (x.left) o.told = o.told == null || x.told == null ? null : Math.max(o.told, x.told);
      o.lines += 1; o.left += x.left; o.from = Math.min(o.from, x.from); o.to = o.left ? null : Math.max(o.to, x.to);
    }
    list = [...by.values()];
  }
  let end = today, quiet = false;
  if (s.marks) {
    const file = list.reduce((m, x) => Math.max(m, x.from, x.to ?? -Infinity), -Infinity), marked = [...new Set(list.map((x) => x.to).filter((d) => d != null))].sort((a, b) => a - b);
    end = file;
    if (marked.length >= T.marks) {
      const gaps = marked.slice(1).map((d, i) => d - marked[i]).sort((a, b) => a - b), last = marked.at(-1);
      quiet = file - last > Math.max(T.quiet, 3 * gaps[Math.floor(gaps.length * 0.9)]);
      // an export of March made in April marks payments past the last invoice: what waits is still counted to the last day of the files, as it is said
      end = Math.min(last, today);
    }
  }
  for (const x of list) { x.done = x.to != null; x.days = (x.done ? x.to : end) - x.from; if (!s.due) x.days = Math.max(0, x.days); }
  // open for more than a year is more likely never marked than still waited for: said apart, and never part of the usual
  const old = list.filter((x) => !x.done && x.days > T.year);
  let live = list.filter((x) => end - x.from <= T.year);
  const out = { step, of: s.of, end: new Date(end * DAY).toISOString().slice(0, 10), quiet, old, dark: [], never: [], skipped: [], usual: null, own: new Map(), stuck: [], few: true, unjudged: [], slower: null };
  if (s.due) { const waiting = list.filter((x) => !x.done && x.days <= T.year); return { ...out, few: false, waiting, stuck: waiting.filter((x) => x.days > 0) }; }
  if (live.filter((x) => x.done).length < T.own) return toDay({ ...out, waiting: live.filter((x) => !x.done) }, list, today);
  const gone = darkWeeks(live, end);
  out.dark = live.filter((x) => gone(x) && !x.done);
  live = live.filter((x) => !gone(x));
  const open = live.filter((x) => !x.done), who = new Map();
  for (const x of live) (who.get(x.who) ?? who.set(x.who, []).get(x.who)).push(x);
  // the longest any took is over all that were done in the last year, the weeks left out included
  const longest = new Map();
  for (const x of list) if (x.done && end - x.to <= T.year) longest.set(x.who, Math.max(longest.get(x.who) ?? 0, x.days));
  const usualOf = (xs, top) => ({ usual: within(xs, 0.5), most: within(xs, T.most), top });
  const own = new Map(), starts = new Map();
  for (const [k, xs] of who) { const done = xs.filter((x) => x.done); starts.set(k, done.map((x) => x.from).sort((a, b) => b - a)); if (done.length >= T.own) own.set(k, { ...usualOf(xs, longest.get(k) ?? 0), ...(s.usual && ont.get(s.of, k)?.[s.usual] != null ? { usual: Math.round(ont.get(s.of, k)[s.usual]) } : {}) }); }
  if (step === "paid") for (const [k, u] of own) own.set(k, latelyOf(who.get(k), u));
  if (step === "paid") for (const [k, u] of own) { const b = beforeSpell(who.get(k), end); if (b && (b.most ?? b.top) < (u.most ?? u.top)) own.set(k, { ...b, usual: Math.min(b.usual ?? u.usual, u.usual), wide: u.wide ?? u.most ?? u.top }); }
  const overtaken = (x) => { const ds = starts.get(x.who); let n = 0; while (n < T.passed && ds[n] > x.from) n += 1; return n; };
  // a customer with nothing marked at all says nothing about how long the step takes
  const told = live.filter((x) => starts.get(x.who).length), half = told.length * 2 >= live.length;
  const every = half && told.filter((x) => x.done).length >= T.all ? usualOf(told, [...longest.values()].reduce((m, d) => Math.max(m, d), 0)) : null;
  // one with no usual of their own is held to the slower of the others', since terms differ from one to the next
  const limits = [...own.values()].map((u) => u.wide ?? u.most ?? u.top).sort((a, b) => a - b), pool = every?.usual != null ? Math.max(every.most ?? every.top, limits[Math.floor(0.9 * (limits.length - 1))] ?? 0) : null;
  const unjudged = [];
  const late = open.filter((x) => {
    // no usual of their own on an invoice with a due day: their terms, and not what slower customers take
    const u = own.get(x.who), terms = step === "paid" && !u && x.by != null ? x.by - x.from : null, limit = u ? (u.wide != null && overtaken(x) >= T.passed ? u.wide : u.most ?? u.top) : terms ?? pool;
    x.self = Boolean(u);
    if (x.told != null) return dayNo(ont.day ?? ont.asOf) > x.told;
    // held to everyone's, or to nothing: the card then can't say that none is past their own usual
    if (!u && terms == null) unjudged.push(x);
    if (limit == null) return false;
    const held = Math.max(limit, x.by != null ? x.by - x.from : 0);
    // with neither a usual of their own nor a due date, their terms may be longer than anyone's: only far past counts
    return x.days >= Math.max(held * (u || x.by != null ? T.over : T.unknown), held + T.least);
  });
  // nothing of theirs is ever marked, while others' is: a customer whose payments are kept elsewhere, or one who never paid
  // the second is new: all of theirs were sent inside half a year
  const count = new Map(), since = (k) => Math.max(...who.get(k).map((x) => x.from)) - Math.min(...who.get(k).map((x) => x.from));
  for (const x of late) count.set(x.who, (count.get(x.who) ?? 0) + 1);
  const mute = new Set([...count].filter(([k, n]) => n >= T.never && !starts.get(k).length && !(step === "paid" && since(k) < T.spell && who.get(k).every((x) => x.by != null))).map(([k]) => k));
  // overtaken: ones that began after it are done. Often, it is how this office marks things; now and then, one was missed
  for (const x of late) x.later = overtaken(x);
  const passed = late.filter((x) => !mute.has(x.who) && x.later >= T.passed), often = passed.length >= T.never && passed.length > T.skips * live.filter((x) => x.done).length;
  return toDay({ ...out, waiting: open, few: !every && !half, partial: out.dark.length > 0 || mute.size > 0, usual: every?.usual ?? (half ? within(told, 0.5) : null), every, own, unjudged, never: late.filter((x) => mute.has(x.who)), skipped: often ? passed : [],
    stuck: late.filter((x) => !mute.has(x.who) && !(often && x.later >= T.passed)), slower: quiet ? null : slowed(who, end) }, list, today);
}
/**
 * How a customer paid before the spell being judged: read as it stood the day the oldest invoice of theirs still past due was sent. Two old
 * ones paid three months late are part of that spell, not a new usual that excuses the rest of it. An old one that four later were paid
 * after is one somebody missed: it is no part of a spell, and is held to all they ever took. Null with nothing past due, or too few paid by then to say.
 */
function beforeSpell(xs, end) {
  const paid = xs.filter((x) => x.done), first = xs.filter((x) => !x.done && x.by != null && x.by < end && paid.filter((d) => d.from > x.from).length < T.passed).reduce((m, x) => Math.min(m, x.from), Infinity);
  if (first === Infinity) return null;
  const then = xs.filter((x) => x.from < first).map((x) => (x.done && x.to <= first ? x : { ...x, done: false, days: first - x.from })), done = then.filter((x) => x.done).sort((a, b) => a.from - b.from);
  if (done.length < T.own) return null;
  return { usual: middle(done.slice(-6).map((x) => x.days)), most: within(then, T.most), top: done.reduce((m, x) => Math.max(m, x.days), 0) };
}
/** A customer who used to pay slowly and got better: the longest of their last few is what they are held to, where it is well under what they took over the year. */
function latelyOf(xs, u) {
  const done = xs.filter((x) => x.done).sort((a, b) => a.from - b.from).slice(-T.lately), was = u.most ?? u.top, now = done.reduce((m, x) => Math.max(m, x.days), 0);
  return done.length === T.lately && now * T.over < was ? { ...u, most: now, wide: was } : u;
}
/** Read, and now said: what still waits has waited to the last day in the files, the day every screen counts to. */
function toDay(out, list, today) {
  for (const x of list) if (!x.done) x.days = Math.max(0, today - x.from);
  return { ...out, marked: out.end, end: new Date(today * DAY).toISOString().slice(0, 10) };
}

/**
 * The 4-week stretches old enough to be done in which four in ten things or more never were, counted by customer so one of them alone
 * can't make a stretch dark: the office wasn't marking them then (a paid date it began to keep in March, a month it
 * skipped). Nothing in such a stretch says how long the step takes.
 */
function darkWeeks(live, end) {
  const done = live.filter((x) => x.done).map((x) => x.days).sort((a, b) => a - b), ripe = done[Math.floor(done.length * 0.9)] ?? 0, blocks = new Map();
  const blockOf = (x) => Math.floor((end - x.from) / T.block);
  for (const x of live) { const b = blockOf(x); if (b * T.block < ripe) continue; const by = blocks.get(b) ?? blocks.set(b, new Map()).get(b), w = by.get(x.who) ?? by.set(x.who, []).get(x.who); w.push(x.done ? 1 : 0); }
  // a customer with nothing marked in any stretch says nothing about which stretches were kept
  const kept = new Set(live.filter((x) => x.done).map((x) => x.who)), dark = new Set();
  for (const [b, by] of blocks) { const shares = [...by].filter(([k]) => kept.has(k)).map(([, xs]) => mean(xs)); if (shares.length >= T.parties && mean(shares) < T.dark) dark.add(b); }
  return (x) => dark.has(blockOf(x));
}

/**
 * Has the step itself slowed? Each thing that has had the time is asked whether it took longer than its own customer's
 * or supplier's usual before it. The last 12 weeks of those are set against the 40 before, and slower is said only past
 * what the 4-week stretches before did by chance, and only where most customers slowed, not one large one. Asked this
 * way, more work from a slow payer is not a slower step. The days said are over each one's own usual, for the same reason.
 */
function slowed(by, end) {
  const asked = [];
  for (const [who, xs] of by) {
    const s = [...xs].sort((a, b) => a.from - b.from), first = s.filter((x) => x.from <= end - T.ripe - 60);
    if (first.filter((x) => x.done).length < T.own) continue;
    const m = within(first, 0.5);
    if (m == null) continue;
    for (const x of s) if (end - x.from > m) asked.push({ who, from: x.from + m, late: x.days > m ? 1 : 0, days: x.days - m, done: x.done, m });
  }
  const now = asked.filter((x) => x.from > end - T.ripe), was = asked.filter((x) => x.from <= end - T.ripe && x.from > end - T.ripe - T.before);
  if (now.length < T.all || was.length < T.all * 2) return null;
  const blocks = new Map(), each = new Map();
  for (const x of was) { const k = Math.floor((end - x.from) / T.block); (blocks.get(k) ?? blocks.set(k, []).get(k)).push(x.late); }
  for (const x of now) (each.get(x.who) ?? each.set(x.who, []).get(x.who)).push(x.late);
  const shares = [...blocks.values()].filter((b) => b.length >= 4).map(mean), p = mean(was.map((x) => x.late));
  if (shares.length < 4) return null;
  const between = Math.sqrt(mean(shares.map((x) => (x - p) ** 2)) / 3), chance = Math.sqrt(p * (1 - p) * (1 / now.length + 1 / was.length));
  const share = mean(now.map((x) => x.late)), most = mean([...each.values()].map(mean));
  if (Math.min(share, most) - p < T.slow || share - p < T.times * Math.max(between, chance)) return null;
  const before = within(was, 0.5), after = within(now, 0.5), days = before == null || after == null ? 0 : after - before;
  return days >= Math.max(3, T.longer * mean(now.map((x) => x.m))) ? { days } : null;
}

/** The steps that hold anything, for the whole business or for one customer or supplier. */
export function flowOf(ont, { thing = null, key = null } = {}, { sees = () => true } = {}) {
  // today where it is known, so a day in another year says which
  const now = ont.day ?? ont.asOf;
  return all(ont).filter((s) => (!thing || s.of === thing) && sees(STEPS[s.step].kind)).map((s) => {
    const d = STEPS[s.step], dollars = d.worth && sees(d.kind, d.worth);
    const mine = (xs) => (thing ? xs.filter((x) => x.who === key) : xs), sum = (xs) => (dollars && xs.some((x) => x.worth != null) ? xs.reduce((t, x) => t + (x.worth ?? 0), 0) : null);
    const waiting = mine(s.waiting), u = (who) => s.own.get(who), show = (x) => (dollars ? x : { ...x, worth: null });
    const group = (list) => {
      const by = new Map();
      for (const x of mine(list)) (by.get(x.who) ?? by.set(x.who, []).get(x.who)).push(show(x));
      return [...by.values()].map((xs) => {
        xs.sort((a, b) => b.days - a.days);
        const x = xs[0], held = x.self ? u(x.who) : s.every;
        return { now, who: x.who, name: x.name, known: x.known, of: s.of, things: xs, count: xs.length, days: x.days, worth: sum(xs), self: Boolean(x.self), usual: held?.usual ?? null, most: held?.most ?? null, top: held?.top ?? null, partial: Boolean(s.partial) };
      }).sort((a, b) => (b.worth ?? 0) - (a.worth ?? 0) || b.days - a.days || (a.who < b.who ? -1 : 1));
    };
    // the most dollars first, or the latest where there are none to see
    const front = (xs) => mine(xs).map(show).sort((a, b) => (b.worth ?? 0) - (a.worth ?? 0) || a.days - b.days);
    const stuck = group(s.stuck), never = group(s.never), named = new Set([...s.stuck, ...s.never].map((x) => x.who));
    // whoever is not named above, the longest wait is still said, and one customer who holds a third of the money
    const far = waiting.reduce((m, x) => (!m || x.days > m.days ? x : m), null), longest = far && !named.has(far.who) && !s.skipped.includes(far) && far.days > 0 ? show(far) : null;
    const top = !thing && dollars && waiting.length >= T.own ? group(waiting)[0] : null, most = top && !named.has(top.who) && top.worth >= T.holds * sum(waiting) && top.worth < sum(waiting) ? top : null;
    return { now, step: s.step, of: s.of, end: s.end, marked: s.marked, quiet: s.quiet, few: s.few, waiting: waiting.length, worth: sum(waiting), overdue: waiting.filter((x) => x.late).length, dated: waiting.some((x) => x.by != null),
      usual: thing ? u(key)?.usual ?? null : s.usual, stuck, held: stuck.reduce((n, x) => n + x.count, 0), never, skipped: front(s.skipped), partial: Boolean(s.partial),
      dark: mine(s.dark).length, unmarked: mine(s.dark).map((x) => x.key), dark_worth: sum(mine(s.dark)), old: front(s.old), old_worth: sum(mine(s.old)), longest, most_of: most, unjudged: mine(s.unjudged).length, slower: thing ? null : s.slower };
  }).filter((s) => s.waiting || s.old.length || s.dark);
}

// ── said and drawn ──
const dayOfNo = (d, now) => dayShort(new Date(d * DAY).toISOString().slice(0, 10), now);
const days = (n) => `${n} ${n === 1 ? "day" : "days"}`;
const cash = (x) => `$${Math.round(x).toLocaleString("en-US")}`;
const many = (n, one) => `${n.toLocaleString("en-US")} ${one}${n === 1 ? "" : "s"}`;

const up = (t) => t.charAt(0).toUpperCase() + t.slice(1);
/** A thing by its number, or by its day where the file gave it none ("Invoice 43047"). */
const numbered = (d, x, now) => (x.no != null && !/, \d{4}-\d\d-\d\d$/.test(x.no) ? `${up(d.one)} ${x.no}` : `${up(d.one)} of ${dayOfNo(x.from, now)}`);

/** One waiting thing: since when, how long, and what of it is still to come. */
function thingSaid(step, x, now) {
  const d = STEPS[step];
  if (d.due) return `Was due ${dayOfNo(x.from, now)}, ${days(x.days)} ago.`;
  return `${up(d.began)} ${dayOfNo(x.from, now)}, ${days(x.days)} ago${x.by != null ? `, and due ${dayOfNo(x.by, now)}` : ""}.${x.lines > 1 && x.left < x.lines ? ` ${x.left} of its ${x.lines} lines still to come.` : ""}`;
}
/** What the waiting ones are held to. */
function usualSaid(step, s) {
  const d = STEPS[step], inDays = (n) => (n < 1 ? "the same day" : `in ${days(n)}`);
  if (s.self) {
    if (s.usual == null || !d.does) return `Over the last year the longest ${d.does ? `${s.name} took` : `one of ${s.name}'s took`} was ${days(s.top)}.`;
    return `Over the last year ${s.name} usually ${d.does} ${inDays(s.usual)}, and ${s.most != null && s.most >= s.usual ? `9 times in 10 within ${s.most}` : `took ${Math.max(s.top, s.usual)} at the longest`}.`;
  }
  if (step === "paid" && s.things[0].by != null) return "Too few of theirs are paid to say what is usual for them, so this goes by the due day.";
  return `${s.partial ? "Leaving out what was never marked, " : ""}${s.most != null ? "9 in 10" : s.partial ? "half" : "Half"} ${d.all} within ${days(s.most ?? s.usual)}.`;
}
/** One customer's or supplier's waiting work: how many, the oldest, and their usual. */
export function stuckSaid(step, s) {
  const d = STEPS[step], x = s.things[0], said = thingSaid(step, x, s.now);
  const first = s.count === 1 ? `${numbered(d, x, s.now)}. ${said}` : `${many(s.count, d.one)}, the oldest ${numbered(d, x, s.now).replace(/^./, (c) => c.toLowerCase())}. ${said}`;
  return d.due ? [first] : [first, usualSaid(step, s)];
}

const ROWS = 5;
const listed = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
/** The steps that hold anything, and under each the customers or suppliers whose work has waited past its usual. */
export function flowCard(ont, of = {}, { href = () => "#", sees, shownAbove = [] } = {}) {
  const steps = flowOf(ont, of, { sees });
  if (!steps.length || (of.thing && !steps.some((s) => s.held || s.skipped.length || s.never.length))) return "";
  const link = (to, name) => `<a href="${esc(href(to))}">${esc(name)}</a>`, note = (html) => `<p class="ob-fl-m">${html}</p>`;
  const row = (to, name, worth, said) => `<li><p class="ob-odd-t">${link(to, name)}${worth != null ? ` <span>${esc(cash(worth))}</span>` : ""}</p><p>${esc(said)}</p></li>`;
  const body = steps.map((s) => {
    const d = STEPS[s.step], n = (k) => k.toLocaleString("en-US"), its = (k) => (k === 1 ? "It" : "They");
    const facts = [`${n(s.waiting)} waiting`, s.worth != null ? cash(s.worth) : null, s.dated ? `${n(s.overdue)} past due` : null, s.usual != null ? `usually ${s.usual < 1 ? "the same day" : days(s.usual)}` : null].filter(Boolean).join(", ");
    // on their own page each waiting thing is a row; on the map each customer or supplier is
    const list = !of.thing ? s.stuck : shownAbove.includes(s.step) ? [] : s.stuck[0]?.things ?? [];
    const rows = list.slice(0, ROWS).map((x) => (of.thing ? row({ thing: x.kind, key: x.key }, numbered(d, x, s.now), x.worth, thingSaid(s.step, x, s.now))
      : row(x.known ? { thing: x.of, key: x.who } : { thing: x.things[0].kind, key: x.things[0].key }, x.name, x.worth, stuckSaid(s.step, x).join(" ")))).join("");
    const notes = [];
    if (list.length > ROWS) notes.push(esc(`${many(list.length - ROWS, of.thing ? d.one : s.of)} more.`));
    if (of.thing && s.stuck[0] && !d.due) notes.push(esc(usualSaid(s.step, s.stuck[0])));
    const one = (x) => `${link({ thing: x.kind, key: x.key }, numbered(d, x, s.now).replace(/^./, (c) => c.toLowerCase()))}${of.thing ? "" : esc(`, ${x.name}`)}`;
    const sums = (v) => (v != null ? esc(`, ${cash(v)}`) : ""), some = (xs) => (xs.length > 3 ? (xs[0].worth != null ? " The largest: " : " The latest: ") : xs.length > 1 ? " They are " : " It is ") + xs.slice(0, 3).map(one).join("; ") + ".";
    if (s.slower) notes.unshift(esc(`This step has slowed: over the last 12 weeks most took longer than each ${s.of}'s own usual before then.`));
    if (s.longest && !d.due) notes.push(`The longest wait is ${one(s.longest)}: ${esc(days(s.longest.days))}.${s.longest.by != null ? ` It ${s.longest.late ? "was" : "is"} due ${esc(dayOfNo(s.longest.by, s.now))}.` : ""}`);
    if (s.most_of) notes.push(`${s.most_of.known ? link({ thing: s.of, key: s.most_of.who }, s.most_of.name) : esc(s.most_of.name)} has ${esc(cash(s.most_of.worth))} of the ${esc(cash(s.worth))} waiting.`);
    if (s.quiet) notes.push(esc(`Nothing is ${d.mark} after ${dayShort(s.marked, s.now)}, so one since then may still show here.`));
    if (s.skipped.length) notes.push(`${n(s.skipped.length)} ${s.skipped.length === 1 ? "is" : "are"} past the usual while later ones have gone through. ${its(s.skipped.length)} may be ${esc(d.old)}, or missed.${some(s.skipped)}`);
    if (s.never.length) {
      const names = s.never.slice(0, 3).map((x) => (x.known ? link({ thing: x.of, key: x.who }, x.name) : esc(x.name)));
      notes.push(`No ${d.one} for ${of.thing ? "them" : listed([...names, ...(s.never.length > 3 ? [`${n(s.never.length - 3)} more`] : [])])} is ${esc(d.mark)}, and ${s.never.length === 1 ? "several wait" : "each has several waiting"} past the usual${s.never[0].worth != null ? esc(`: ${cash(s.never.reduce((t, x) => t + (x.worth ?? 0), 0))}`) : ""}.`);
    }
    if (s.dark) notes.push(`${n(s.dark)} more${sums(s.dark_worth)}${s.dark_worth != null ? "," : ""} ${s.dark === 1 ? "is" : "are"} left out of all this, the usual days included: ${s.dark === 1 ? "it is" : "they are"} from weeks when many were never ${esc(d.mark)}.`);
    if (s.old.length) notes.push(`${n(s.old.length)} more${sums(s.old_worth)}${s.old_worth != null ? "," : ""} ${s.old.length === 1 ? "has" : "have"} been open over a year. ${its(s.old.length)} may be ${esc(d.old)}.${some(s.old)}`);
    const state = s.held ? `${n(s.held)} ${d.due ? "late" : "past the usual"}` : s.few ? `Too few ${d.mark} to say what is usual` : s.quiet || s.old.length || s.skipped.length || s.never.length || s.unjudged || !s.waiting ? "" : d.due ? "None late" : `None past ${of.thing ? "their" : `each ${s.of}'s`} own usual`;
    return `<section class="ob-fl"><header><h3>${esc(d.title)}</h3><p>${esc(facts)}</p>${state ? `<p class="ob-fl-h${s.held ? " is-held" : ""}">${esc(state)}</p>` : ""}</header>${rows ? `<ul class="ob-odd-l">${rows}</ul>` : ""}${notes.map(note).join("")}</section>`;
  }).join("");
  return `<section class="ws-card ob-flow"><header class="ws-card-h"><h2 class="ws-label">Where work waits</h2><p class="ws-label ws-count">${esc(`As of ${dayShort(steps[0].end, steps[0].now)}`)}</p></header>${body}</section>`;
}
