/**
 * Reminders a piece declares (docs/build/BUILDER.md, section 11): "60 days before the contract ends", "every 90 days", "over 40 pallets at one
 * customer". A small fixed set, worked out here from what was entered. No code of a piece runs on our server, and a rule holds nothing that loops.
 *
 *   checkReminders(raw, { kinds, changes, open_to, no })   the manifest's list, tidied. no(words): what to fix
 *   named(reminders, was, used)         each with its id: the one it had in the version before, where that is certain, and otherwise one never used. unsure: a rule
 *                                       of the version before may be this one, so the owner alone hears it until they choose
 *   rulesOf(manifest)                   [{ key, r, def }]. key: its id
 *   heldWords(rule)                     what its writer typed that has a number in it, or speaks of money: only who sees costs and prices hears it, until the
 *                                       owner opens those very words to somebody
 *   lookOver(rule, rows, { today, since, told })    what one rule finds: { items, next, none, past, odd, short }
 *       rows: [{ key, name, row, day, entry }] of its kind that its filter lets through; since: the last morning looked at; told(subject): the due day
 *       it was last told for. items: those that wait now, each { subject, due, day, tell }. tell: it is news. next: the days still to come, soonest first
 *       none: no day entered, or one that is no day; past: gone by before anybody could be told; odd: marked done on a day still to come; short: left out of a total
 *   dayAfter(iso, n, unit)              days, weeks or months on. A month with fewer days gives its last one, always counted from the day given
 *   saysOf(rule)                       its writer's words before any one thing is meant: no bare name in braces reaches a screen
 *   ruleSaid(rule), itemParts(rule, item, today), wordsSaid(rule, item, today)    our own words for each, and the ones its writer gave it, filled in
 *   inQuotes(words), noQuotes(words)    somebody else's words beside ours, in quotes that nothing in them can end; and the words with no such mark left in them
 *   nameSaid(name)                     the same for the name at the head of a row, where a plain number or code stands as it is
 *   mailSaid(rule, item, today)         one as it leaves in a message: whatever a person or their Claude wrote stands in quotes, the names of things and fields too
 *   notesOf(rule, look, sees)           what it can't say anything about, once a rule
 *   alertSaid(lines, { owner })         one alert for all of a morning's: { title, body }. The title is ours, with the software's name; one reminder a line
 *   outward(words, max)                 a name or a note as it may leave in an email: one line, no address in it that a mail program would open
 *
 * Every day here is a day where the business is (YYYY-MM-DD), so a change of the clocks moves nothing. Pure: the day is given.
 */
import { dayIs, daySays } from "./day_said.js";
import { GIVEN } from "../access.js";
import { dollars, keptSaid, workedSaid } from "./amount.js";
import { fold } from "../trade_words.js";
import { called, conditionSay, inDollars, isMoney, theOne } from "./manifest.js";
import { dayShort, timeWords } from "./time.js";

export const MOST_RULES = 10, SPAN = { days: 3650, weeks: 520, months: 120 };
/** How long one with nothing to press stands on Today after its day. */
export const STANDS = 7;
const FIELDS = ["kind", "where", "before", "after", "every", "date", "done", "next", "over", "sum", "count", "by", "to", "says"];
const own = (o, k) => typeof k === "string" && Object.hasOwn(o ?? {}, k), isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? ""), n$ = (n) => n.toLocaleString("en-US");
const whole = (n, from, to) => Number.isInteger(n) && n >= from && n <= to;

// ── days ──
const DAY = 86400000, noon = (iso) => Date.parse(`${iso}T12:00:00Z`), two = (n) => String(n).padStart(2, "0");
const isoOf = (ms) => { const s = Number.isFinite(ms) && Math.abs(ms) < 8.64e15 ? new Date(ms).toISOString() : ""; return /^\d{4}-/.test(s) ? s.slice(0, 10) : null; };
export const isDay = (s) => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && isoOf(noon(s)) === s;
export const daysBetween = (a, b) => Math.round((noon(b) - noon(a)) / DAY);
export function dayAfter(iso, n, unit = "days") {
  if (unit !== "months") return isoOf(noon(iso) + n * (unit === "weeks" ? 7 : 1) * DAY);
  const [y, m, d] = iso.split("-").map(Number), at = y * 12 + m - 1 + n, year = Math.floor(at / 12), month = at - year * 12;
  if (year < 1 || year > 9999) return null;
  const end = new Date(Date.UTC(2000, month + 1, 0)); end.setUTCFullYear(year, month + 1, 0);
  return `${String(year).padStart(4, "0")}-${two(month + 1)}-${two(Math.min(d, end.getUTCDate()))}`;
}
const from = (iso, today) => { const n = daysBetween(today, iso); return n === 0 ? "today" : n === 1 ? "tomorrow" : n === -1 ? "yesterday" : n > 0 ? `in ${n$(n)} days` : `${n$(-n)} days ago`; };

// ── what a manifest may declare ──
export function checkReminders(raw, { kinds, changes, open_to, no }) {
  const out = [];
  for (const [i, x] of raw.entries()) {
    const at = `reminders[${i}]`, bad = (words) => no(`${at}${words}`), had = out.length;
    if (!isObject(x)) { bad(" is { kind, before or after or every, date, to }, or { kind, over, sum or count, by, to }."); continue; }
    const odd = Object.keys(x).filter((k) => !FIELDS.includes(k)); if (odd.length) { bad(`.${String(odd[0]).slice(0, 40)} isn't a field of a reminder. They are ${FIELDS.join(", ")}.`); continue; }
    const def = own(kinds, x.kind) ? kinds[x.kind] : null; if (!def) { bad(".kind is one this piece adds."); continue; }
    const fields = def.fields, dated = (p) => p === "day" || (own(fields, p) && ["date", "time"].includes(fields[p].type)), which = ["before", "after", "every", "over"].filter((k) => x[k] !== undefined), r = { kind: x.kind }; let ok = true; const wrong = (w) => { ok = false; bad(w); };
    if (which.length !== 1) { bad(" has one of before, after, every or over."); continue; }
    const [sort] = which, allowed = { before: ["date", "done"], after: ["date", "done"], every: ["date", "done", "next"], over: ["sum", "count", "by"] }[sort], extra = ["date", "done", "next", "sum", "count", "by"].find((k) => x[k] !== undefined && !allowed.includes(k));
    if (extra) { bad(`.${extra} doesn't go with ${sort}. With it go ${allowed.join(", ")}.`); continue; }
    if (sort === "over") {
      if (typeof x.over !== "number" || !Number.isFinite(x.over) || Math.abs(x.over) > 1e12) wrong(".over is a number."); else r.over = x.over;
      if ((x.sum !== undefined) === (x.count !== undefined) || (x.count !== undefined && x.count !== true)) wrong(` has sum: a number of ${x.kind}, or count: true.`);
      else if (x.sum !== undefined && fields[own(fields, x.sum) ? x.sum : ""]?.type !== "number") wrong(`.sum: ${String(x.sum).slice(0, 40)} isn't a number of ${x.kind}.`); else if (x.sum !== undefined) r.sum = x.sum; else r.count = true;
      if (x.by !== undefined) { if (!own(def.links, x.by)) wrong(`.by is one of ${x.kind}'s links${Object.keys(def.links ?? {}).length ? ` (${Object.keys(def.links).join(", ")})` : ", and it has none"}. Leave it out for all of them together.`); else r.by = x.by; }
    } else {
      if (sort === "every") {
        const [unit, ...more] = isObject(x.every) ? Object.keys(x.every) : [];
        if (more.length || !own(SPAN, unit) || !whole(x.every[unit], 1, SPAN[unit])) wrong(`.every is { "days": 90 }, { "weeks": 2 } or { "months": 3 }: a whole number, up to ${SPAN.days} days, ${SPAN.weeks} weeks or ${SPAN.months} months. A day is the shortest: reminders go out once a morning.`); else r.every = { [unit]: x.every[unit] };
      } else if (!whole(x[sort], 0, SPAN.days)) wrong(`.${sort} is a whole number of days, 0 to ${SPAN.days}.`); else r[sort] = x[sort];
      if (!dated(x.date)) wrong(`.date is a date or a time of ${x.kind}${sort === "every" ? " to count from" : ""}, or "day" for the day it was entered.`); else r.date = x.date;
      if (x.done !== undefined) {
        const may = changes.some((c) => c.kind === x.kind && c.may.includes("edit") && (!c.only || c.only.includes(x.done)));
        if (!own(fields, x.done) || fields[x.done].type !== "date" || x.done === x.date) wrong(`.done is a date of ${x.kind} other than ${String(x.date).slice(0, 40)}, for the day it was last done: Hubricon fills it in when somebody presses Mark done.`);
        else if (!may) wrong(`.done: nobody may edit ${x.done} of ${x.kind}, so nobody could mark it done. Say who may, in changes.`); else r.done = x.done;
      }
      if (sort === "every") { if (x.next !== undefined && !["done", "schedule"].includes(x.next)) wrong('.next is "done", counted from the day it was done, or "schedule", which keeps to the days counted from date.'); else if (x.next === "done" && x.done === undefined) wrong('.next: "done" needs done, the date that says when it was last done.'); else r.next = x.next ?? (r.done ? "done" : "schedule"); }
    }
    const where = x.where === undefined ? [] : Array.isArray(x.where) ? x.where : [x.where]; r.where = where;
    if (where.length > 6) wrong(".where is up to 6 conditions."); else for (const [j, c] of where.entries()) { const s = conditionSay(c, fields, `${at}.where[${j}]`); if (s) { ok = false; no(s); } }
    const to = x.to ?? ["owner"], strange = Array.isArray(to) ? to.filter((t) => t !== "owner" && !(GIVEN.includes(t) && open_to.includes(t))) : [];
    if (!Array.isArray(to) || !to.length) wrong('.to is who hears it: "owner", and roles this piece is open to.'); else if (strange.length) wrong(`.to: ${strange.map((t) => String(t).slice(0, 40)).join(", ")} can't open this piece, so it can't be reminded of what is in it. to takes "owner" and roles in open_to. The owner can pick people by name.`); else r.to = ["owner", ...GIVEN].filter((t) => to.includes(t));
    if (x.says !== undefined) {
      const holes = typeof x.says === "string" ? [...x.says.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((p) => !own(fields, p)) : [];
      if (typeof x.says !== "string" || !x.says.trim() || x.says.length > 120) wrong(".says is up to 120 characters, shown in quotes as your words. Leave it out if the facts are enough: Hubricon says those.");
      else if (sort === "over" && /\{/.test(x.says)) wrong(".says can't hold a value here: it stands for many things at once."); else if (holes.length) wrong(`.says: no ${holes.join(", ")} on ${x.kind}.`); else r.says = x.says.trim();
    }
    const twin = ok ? out.findIndex((o) => alike(o) === alike(r)) : -1; if (twin >= 0) { bad(` says the same as reminders[${twin}]. Keep one, with everybody who hears it in its to.`); continue; }
    if (ok && had === out.length) out.push(r);
  }
  if (raw.length > MOST_RULES) no(`reminders: at most ${MOST_RULES}.`);
  return out;
}

// ── which rule is which ──
const span = (r) => Object.entries(r.every)[0];
const base = (r) => (r.over !== undefined ? `${r.kind} ${r.sum ? `sum ${r.sum}` : "count"} by ${r.by ?? "all"}` : r.every ? `${r.kind} every ${span(r).reverse().join(" ")} ${r.date}${r.next === "done" ? " from done" : ""}` : `${r.kind} ${r.before ?? r.after} ${r.before !== undefined ? "before" : "after"} ${r.date}`);
/** All it says and looks at, but for who hears it; and what it looks at alone. */
const alike = ({ to, id, unsure, ...r }) => JSON.stringify([base(r), r.where, r.over ?? null, r.done ?? null, r.next ?? null, r.says ?? null]), looks = (r) => JSON.stringify([base(r), r.where, r.over ?? null]);
/**
 * A rule is known by what it is and never by its place in the list. It is the same as one before when it is that one word for word, when it alone looks at
 * the same things under the same filter and limit, or when it is the only one of its sort in both. Where one of the version before is then left without its
 * like, nothing tells whether a new one is that one changed.
 */
export function named(reminders, was = [], used = []) {
  const out = reminders.map((r) => ({ ...r })), left = new Set(was), taken = new Set([...was.map((r) => r.id), ...used]);
  for (const same of [alike, looks, base]) for (const r of out) {
    if (r.id) continue; const k = same(r), mine = out.filter((x) => same(x) === k), theirs = was.filter((x) => same(x) === k);
    if (mine.length === 1 && theirs.length === 1 && left.has(theirs[0])) { left.delete(theirs[0]); r.id = theirs[0].id; if (theirs[0].unsure) r.unsure = true; }
  }
  for (const r of out) if (!r.id) { let id = base(r); for (let n = 2; taken.has(id); n += 1) id = `${base(r)} ~${n}`; taken.add(id); r.id = id; if (left.size) r.unsure = true; }
  return out;
}
export function rulesOf(m) {
  const kinds = new Map(m.adds.map((k) => [k.id, k])), all = (m.reminders ?? []).filter((r) => kinds.has(r.kind));
  return (all.every((r) => r.id) ? all : named(all)).map((r) => ({ key: r.id, r, def: kinds.get(r.kind) }));
}
/** Every property a rule rests on or shows: whoever may not see one of them hears nothing of it. */
export const usesOf = ({ r, def }) => [...new Set([def.key, r.over === undefined && def.title, ...r.where.map((c) => c.property), r.date, r.done, r.sum, r.by, ...(r.says ? [...r.says.matchAll(/\{(\w+)\}/g)].map((m) => m[1]) : [])].filter((p) => p && p !== "day"))];

// ── a number its writer typed ──
const MONEY_WORDS = /[$€£¥¢]|\b(usd|dollars?|bucks|cents?|percent|pct|prices?|costs?|margins?|profits?|markups?)\b|\d\s*%/i;
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b\\.?", OF_MONTH = "(?:0?[1-9]|[12]\\d|3[01])", YEAR = "(?:19|20)\\d\\d", END = "(?![\\p{N}]|[.,:/%-]\\p{N})", START = "(?<![\\p{L}\\p{N}]|\\p{N}[.,:/-]|[-$€£¥¢])";
/** What is plainly a date. */
const PLAIN = [`${START}${YEAR}-(?:0[1-9]|1[0-2])-${OF_MONTH}${END}`, `${START}(?:0?[1-9]|1[0-2])/${OF_MONTH}/(?:${YEAR}|\\d\\d)${END}`, `\\b${MONTH} ${OF_MONTH}(?:st|nd|rd|th)?${END}(?:,? ${YEAR}${END})?`,
  `${START}${OF_MONTH}(?:st|nd|rd|th)?(?: of)? ${MONTH}(?:,? ${YEAR}${END})?`, `${START}(?:[12]?1st|2?2nd|2?3rd|(?:[4-9]|1\\d|2[04-9]|30)th)\\b`].map((x) => new RegExp(x, "giu"));
/** What is plainly a count of days, weeks or months: "60 days", "a 30-day notice". Not "49 day rate", nor any with a word of money or of a rate beside it. */
const COUNT = new RegExp(`${START}(?:0*1[ -](?:day|week|month)|\\d{1,4} (?:days|weeks|months)|\\d{1,4}[ -](?:day|week|month)(?= (?:notice|warning|deadline|mark|limit|wait|check|inspection|service|review)\\b))\\b`, "giu");
const RATE = /\b(?:rates?|charg\w+|fees?|pay|pays|paid|payments?|wages?|salar\w+|rent|rents|rented|quot\w+|bill\w*|invoic\w+|buy\w*|bought|sell\w*|sold|worth|values?|discounts?|each|apiece|per|runs?|money)\b/i;
const counted = (s) => s.replace(COUNT, (m, i) => { const near = [...s.slice(0, i).split(/\s+/).filter(Boolean).slice(-3), ...s.slice(i + m.length).split(/\s+/).filter(Boolean).slice(0, 3)].join(" "); return RATE.test(near) || MONEY_WORDS.test(near) ? m : " "; });
export function heldWords({ r, def }) {
  const typed = PLAIN.reduce((s, re) => s.replace(re, " "), counted((r.says ?? "").normalize("NFKC").replace(/\{\w+\}/g, " ")));
  return [...(r.over !== undefined ? [ruleSaid({ r, def })] : []), ...(/\p{N}/u.test(typed) || MONEY_WORDS.test(r.says ?? "") ? [r.says] : [])];
}

// ── what it finds ──
const dayIn = (x, p) => { const v = p === "day" ? x.day : x.row[p]; const d = typeof v === "string" ? v.slice(0, 10) : null; return isDay(d) ? d : null; };
/** The day a schedule was last due on, up to today, or its first. Worked out, not walked to. */
function scheduled(start, n, unit, today) {
  const at = (k) => dayAfter(start, k * n, unit), months = (a, b) => (b.slice(0, 4) - a.slice(0, 4)) * 12 + (b.slice(5, 7) - a.slice(5, 7));
  let k = Math.max(1, Math.floor((unit === "months" ? months(start, today) : daysBetween(start, today) / (unit === "weeks" ? 7 : 1)) / n) + 1);
  while (k > 1 && (at(k) ?? "9999-99-99") > today) k -= 1;
  return { k, at };
}
/**
 * Which round of a schedule a day of doing it belongs to, 0 for none: the one it came after, or the next where it was done shortly before that, within the
 * last third of the way and nearer to it than to the one before. So a job done two days early isn't asked for again, and one done late doesn't silence the next.
 */
function roundOf(start, n, unit, did) {
  if (did < start) return 0;
  const { k, at } = scheduled(start, n, unit, did), last = at(k) !== null && at(k) <= did ? k : 0, next = at(last + 1); if (!next) return last;
  const since = daysBetween(last ? at(last) : start, did), left = daysBetween(did, next); return left < since && left <= Math.round((since + left) / 3) ? last + 1 : last;
}
/** One thing under a rule on a day of its own: { none }, { odd }, or when it is due, whether it waits now, and whether it had gone by. */
function dueOf(r, x, today) {
  const day = dayIn(x, r.date), did = r.done ? dayIn(x, r.done) : null;
  if (did && did > today) return { odd: did };
  if (r.every) {
    const [unit, n] = span(r);
    if (r.next === "done") { const start = did ?? day, due = start && dayAfter(start, n, unit); return due ? { due, day: start, waits: due <= today, did } : { none: true }; }
    if (!day) return { none: true };
    const { k, at } = scheduled(day, n, unit, today), due = at(k), last = did ? roundOf(day, n, unit, did) : 0; if (!due) return { none: true };
    if (last >= k) { const next = at(last + 1); return next ? { due: next, day, waits: false, did } : { none: true }; }
    if (due > today) return { due, day, waits: false, did };
    const behind = r.done ? k - 1 - last : 0;
    return { due, day, waits: r.done ? true : today <= dayAfter(due, STANDS), did, behind, then: at(k + 1) };
  }
  if (!day) return { none: true };
  const due = dayAfter(day, r.before !== undefined ? -r.before : r.after); if (!due) return { none: true };
  if (did) return { due, day, handled: true };   // done is done, on whatever day: a bill paid before anybody had to ask
  if (due > today) return { due, day, waits: false, did };
  const last = dayAfter(due > day ? due : day, STANDS);
  return { due, day, did, waits: Boolean(r.done) || last === null || today <= last, gone: r.before !== undefined ? day < today : !r.done && today > last };
}

export function lookOver(rule, rows, { today, since = null, told = () => null }) {
  const { r } = rule, out = { items: [], next: [], none: [], past: [], odd: [], short: [] }, last = [since ?? dayAfter(today, -1), dayAfter(today, -STANDS)].sort().at(-1);
  if (r.over !== undefined) {
    const groups = new Map();
    for (const x of rows) {
      const name = r.by ? x.row[r.by] : "", v = r.sum ? x.row[r.sum] : 1;
      if ((r.by && (name == null || name === "")) || typeof v !== "number" || !Number.isFinite(v)) { out.short.push(x); if (r.by && !name) continue; }
      const k = fold(String(name)), g = groups.get(k) ?? groups.set(k, { subject: k, name: r.by ? String(name) : "", total: 0, n: 0, of: [], unsaid: 0 }).get(k);
      g.of.push(x); if (typeof v === "number" && Number.isFinite(v)) { g.total += v; g.n += 1; } else g.unsaid += 1;
    }
    for (const g of groups.values()) { g.total = Math.round(g.total * 1e6) / 1e6; if (g.total > r.over) out.items.push({ ...g, due: "over", tell: told(g.subject) !== "over" }); else out.next.push(g); }
    out.items.sort((a, b) => b.total - a.total || (a.subject < b.subject ? -1 : 1)); out.next.sort((a, b) => b.total - a.total);
    return out;
  }
  for (const x of rows) {
    const d = dueOf(r, x, today), item = { subject: x.key, name: x.name, of: [x], due: d.due, day: d.day, did: d.did, behind: d.behind ?? 0 };
    if (d.odd) { out.odd.push({ ...x, on: d.odd }); continue; }
    if (d.none) { out.none.push(x); continue; }
    if (d.handled) continue;
    if (d.due > today) { out.next.push(item); continue; }
    if (d.then) out.next.push({ ...item, due: d.then });
    const was = told(x.key) === d.due, fresh = d.due > last;
    // its day had gone by before this rule, or this thing, was here to be told of
    if (d.gone && !was && !fresh) { out.past.push(x); continue; }
    if (d.waits || fresh) out.items.push({ ...item, tell: !was });
  }
  const by = (a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.name.localeCompare(b.name, "en", { numeric: true })); out.items.sort(by); out.next.sort(by);
  return out;
}

// ── the words ──
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]+/g;
/** Cut between two words, but for one word that is longer than there is room for. */
const cut = (s, max) => { const xs = [...s]; if (xs.length <= max) return s; const head = xs.slice(0, max - 1).join(""), at = xs[max - 1] === " " ? head.length : head.lastIndexOf(" "); return `${(at > head.length / 3 ? head.slice(0, at) : head).trimEnd()}\u2026`; };
export const tidyLine = (s, max = 80) => cut(String(s ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim(), max);
/**
 * A mail program makes a link of anything that looks like an address. The dot in one is put as a dot that looks the same and isn't one, so a name
 * such as Fields.com still reads right and opens nothing.
 */
export const outward = (s, max = 60) => tidyLine(String(s ?? "").replace(/\b[a-z][a-z0-9+.-]*:\/*(?=\S)/gi, (m) => (/^(https?|ftp|mailto|javascript|data|tel|sms|file|wss?):/i.test(m) || m.includes("//") ? "" : m)).replace(/(?<=[^\s.])[.\u3002\uff0e\uff61](?=\p{L})|(?<=[^\s.\d])[.\u3002\uff0e\uff61](?=\d)/gu, "\u2024").replace(/@(?=\S)/g, " at "), max);
/** Every quote mark and bracket by its class in Unicode, but for ( ) [ ] { }, and the marks that look like a quote and are classed as something else. */
const MARKS = /(?![()[\]{}])[\p{Pi}\p{Pf}\p{Ps}\p{Pe}"\u02ba\u02dd\u02ee\u05f4\u2033\u2034\u2036\u2037\u2057\u275b-\u2760\u3003\uff02\u{1f676}-\u{1f678}]|['\u00b4`\u02b9\u02bc\u2032\u2035]{2,}/gu;
export const noQuotes = (s) => String(s ?? "").replace(MARKS, "'").replace(/'{2,}/g, "'");
/** Somebody else's words among ours: in quotes that nothing in them can end. In a message they leave with no address in them, too. */
const theirs = (s) => `\u201c${outward(noQuotes(s))}\u201d`, asIs = (s) => s;
export const inQuotes = (s, max = 80) => `\u201c${tidyLine(noQuotes(s), max)}\u201d`;
/** A thing's name at the head of a row: in quotes, as all that is somebody else's, but for a plain number or code ("5186", "WO-118"), which can say nothing of its own. */
export const nameSaid = (s) => (/^(?=.*\p{N})[\p{L}\p{N}#/-]{1,16}$/u.test(String(s)) ? String(s) : inQuotes(s));
const words = (def, p) => (p === "day" ? "entered" : called(def, p)), dayOf = (def, p) => { const w = words(def, p); return `"${w}"${/\b(?:day|date)\b/i.test(w) ? "" : " day"}`; }, lower = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
/** What a total is of, where the unit alone doesn't say it: "fee on rentals come to $500", and moves come to 45 pallets. */
const totalOf = (def, p, q = asIs) => { const w = called(def, p); return /^(?:how|what|which|the)\b/i.test(w) ? "" : `${q(w)} on `; };
/** kept: as it was typed or came. A total is worked out, and is said to the cent. */
const amount = (f, v, q = asIs, kept = true) => (isMoney(f) && inDollars(f) ? dollars(v, { kept }) : `${(kept ? keptSaid : workedSaid)(v)}${f?.unit ? ` ${q(f.unit)}` : ""}`);
/** A total beside its limit. Where the cent would make the two one, it is said in full, or "$5 is over $5" is what they read. */
export const totalSaid = (f, v, over, q = asIs) => { const said = amount(f, v, q, false); return over !== undefined && v !== over && said === amount(f, over, q) ? amount(f, v, q) : said; };
const every = (r) => { const [unit, n] = span(r); return n === 1 ? `every ${unit.slice(0, -1)}` : `every ${n$(n)} ${unit}`; };
const SAID = { "=": "is", "!=": "isn't", "<": "is under", "<=": "is at most", ">": "is over", ">=": "is at least", in: "is one of", contains: "has" };
export const valueSaid = (f, v, max = 40) => (Array.isArray(v) ? v.map((x) => valueSaid(f, x)).join(", ") : typeof v === "boolean" ? (v ? "yes" : "no") : typeof v === "number" ? (isMoney(f) ? amount(f, v) : keptSaid(v)) : ["date", "time"].includes(f.type) && /^[+-]\d+$/.test(v) ? `${Number(v.slice(1)) ? `${Number(v.slice(1))} days ${v[0] === "+" ? "after" : "before"} ` : ""}that morning` : v === "today" && ["date", "time"].includes(f.type) ? "that morning" : tidyLine(v, max));
const condition = (def, c) => { const f = def.properties[c.property], p = words(def, c.property); return c.op === "empty" ? `${p} is empty` : c.op === "filled" ? `${p} is filled in` : ["date", "time"].includes(f.type) ? `${p} ${daySays(c.op, c.value, "that morning") ?? `${dayIs(c.op) ?? SAID[c.op]} ${valueSaid(f, c.value)}`}` : `${p} ${SAID[c.op]} ${valueSaid(f, c.value)}`; };

export function ruleSaid({ r, def }) {
  const one = lower(def.name), day = r.date === "day" ? "the day it was entered" : `its ${dayOf(def, r.date)}`, dated = (n, side) => (r.date === "day" ? (n ? `${n$(n)} ${n === 1 ? "day" : "days"} after each ${one} is entered` : `The day each ${one} is entered`) : n ? `${n$(n)} ${n === 1 ? "day" : "days"} ${side} the ${dayOf(def, r.date)} of each ${one}` : `On the ${dayOf(def, r.date)} of each ${one}`);
  const months = r.every?.months !== undefined ? ". A month too short for that day has it on its last day" : "";
  const said = r.over !== undefined ? `When ${r.sum ? `${totalOf(def, r.sum).replace(/^(?=.)/, "the ")}${lower(def.plural)} come to more than ${amount(def.properties[r.sum], r.over)}` : `there are more than ${n$(r.over)} ${lower(def.plural)}`}${r.by ? ` for one ${called(def, r.by)}` : ""}`
    : r.every ? `${every(r).replace(/^e/, "E")}, for each ${one}, counted from ${r.next === "done" ? `the day it was last marked done, or from ${day} until then` : day}${months}`
      : r.before !== undefined && r.date === "day" ? `The day each ${one} is entered` : dated(r.before ?? r.after, r.before !== undefined ? "before" : "after");
  return `${said}${r.where.length ? `${months ? ". Only" : ", only"} where ${list(r.where.map((c) => condition(def, c)))}` : ""}.`;
}
const thing = (def, name, clean) => { const n = clean(name); return fold(n).startsWith(fold(def.name)) ? n : `${def.name} ${n}`; };
export function mailSaid(rule, x, today) { const { name, fact } = itemParts(rule, x, today, outward, theirs); return name ? `${theirs(name)}: ${fact}` : fact; }
/** What is known of one, and no more: which it is, and the day itself and how far off it is, never that somebody is late. q: what is done to each word of theirs. */
export function itemParts({ r, def }, x, today, clean = tidyLine, q = asIs) {
  if (r.over !== undefined) return { name: r.by ? clean(x.name) : "", fact: `${r.sum ? `${totalOf(def, r.sum, q)}${q(lower(def.plural))} come to ${totalSaid(def.properties[r.sum], x.total, r.over, q)}, over ${amount(def.properties[r.sum], r.over, q)}` : `${n$(x.total)} ${q(lower(x.total === 1 ? def.name : def.plural))}, over ${n$(r.over)}`}${x.unsaid ? `, with ${n$(x.unsaid)} that ${x.unsaid === 1 ? "doesn't" : "don't"} say` : ""}` };
  const name = thing(def, x.name, clean);
  if (!r.every) return { name, fact: `${r.date === "day" ? "entered" : q(words(def, r.date))} ${dayShort(x.day, today)}, ${from(x.day, today)}` };
  return { name, fact: `${every(r)}, due ${dayShort(x.due, today)}${r.done ? `, ${x.did ? `last marked done ${dayShort(x.did, today)}` : "not marked done yet"}` : ""}${x.behind > 0 ? `, and ${n$(x.behind)} before that not marked done` : ""}` };
}
/** Its writer's words where no one thing is meant yet, as on the panel that turns it on: "{awning} is due a wash" reads "(awning) is due a wash", as an empty box reads "(no awning)" below. */
export const saysOf = ({ r, def }, says = r.says) => (says ? says.replace(/\{(\w+)\}/g, (_, p) => `(${own(def.properties, p) ? called(def, p) : p.replace(/_/g, " ")})`) : null);
/** Its writer's words, with what they name filled in. */
export function wordsSaid({ r, def }, x, today, clean = tidyLine) {
  if (!r.says) return null;
  const shown = (p) => { const f = def.properties[p], v = x.of[0].row[p] ?? null; return v === null || v === "" ? `(no ${called(def, p)})` : f.type === "date" && isDay(v) ? dayShort(v, today) : f.type === "time" ? `${dayShort(String(v).slice(0, 10), today)}, ${timeWords(v)}` : f.type === "number" ? (isMoney(f) ? amount(f, v) : keptSaid(v)) : typeof v === "boolean" ? (v ? "yes" : "no") : clean(v, 60); };
  return clean(noQuotes(r.says.replace(/\{(\w+)\}/g, (_, p) => shown(p))), 160);
}
/**
 * What one press on a reminder changes, in the software's own words: the day it fills in, and what stood there. act: the button, as the change it makes and never
 * as a reminder put away; note: beside it, before it is pressed; said: after.
 */
export function doneSaid({ r, def }, x, today, from) {
  // what it means says more than its short name: "day it came back" and not "back"
  const means = tidyLine(def.properties[r.done].means, 60).replace(/^(?:the|its|a|an) (?=\S)/i, ""), was = x.of[0].row[r.done] ?? null, day = inQuotes(means || words(def, r.done), 60), now = dayShort(today, today), old = was === null || was === "" ? null : isDay(String(was).slice(0, 10)) ? dayShort(String(was).slice(0, 10), today) : inQuotes(was, 40), name = inQuotes(x.name || def.name);
  return { act: `Set ${day} to ${now}`, note: `This changes ${name} in ${inQuotes(from)}. Its ${day} ${old ? `says ${old}` : "is empty"} now.`, said: `${name}: ${day} is now ${now}. ${old ? `It said ${old}` : "It was empty"} before.` };
}
const some = (xs) => { const names = xs.slice(0, 3).map((x) => inQuotes(x.name, 60)); return xs.length > 3 ? `${names.join(", ")} and ${n$(xs.length - 3)} more` : list(names); };
export function notesOf(rule, look, sees = () => true) {
  const { r, def } = rule, of = (k) => look[k].filter((x) => sees([x])), many = (n) => `${n$(n)} ${lower(n === 1 ? def.name : def.plural)}`, out = [], raw = (x) => (r.date === "day" ? x.day : x.row[r.date]) ?? "", none = of("none").filter((x) => raw(x) === ""), unread = of("none").filter((x) => raw(x) !== ""), past = of("past"), odd = of("odd"), short = of("short");
  if (none.length) out.push(`No ${r.date === "day" ? "day entered" : dayOf(def, r.date)} on ${many(none.length)}, so there is no reminder for ${none.length === 1 ? "it" : "them"}: ${some(none)}.`);
  if (unread.length) out.push(`The ${dayOf(def, r.date)} on ${many(unread.length)} can't be read as a day, so there is no reminder for ${unread.length === 1 ? "it" : "them"}: ${some(unread)}.`);
  if (odd.length) out.push(`${many(odd.length)} ${odd.length === 1 ? "is" : "are"} marked done on a day still to come, so nothing is said before it: ${some(odd)}, ${dayShort(odd[0].on, "0")}.`);
  // gone by before the rule was there, or on mornings nobody looked: which of the two isn't known, so it isn't said
  if (past.length) out.push(`The day has passed on ${many(past.length)}, and no reminder went out for ${past.length === 1 ? "it" : "them"}: ${some(past)}.`);
  if (short.length) out.push(`${many(short.length)} ${short.length === 1 ? "says" : "say"} no ${[r.sum, r.by].filter(Boolean).map((p) => theOne(def, p).replace(/^the /, "")).join(" or no ")}, so a total leaves ${short.length === 1 ? "it" : "them"} out: ${some(short)}.`);
  return out;
}
/** lines: [{ said, words, from }], those due first at the top. The facts are ours; what stands in quotes was typed by them or written by their Claude. */
export function alertSaid(lines, { owner = true } = {}) {
  const n = lines.length, kept = [], from = [...new Set(lines.map((x) => x.from).filter(Boolean).map(theirs))], whose = owner ? "your" : "the company's"; let size = 0;
  for (const x of lines.slice(0, 3)) { const s = `${x.said}.${x.words ? ` \u201c${x.words}\u201d` : ""}`, t = size + s.length > 400 ? `${x.said}.` : s; if (kept.length && size + t.length > 400) break; kept.push(t); size += t.length; }
  const top = `In quotes: what was typed into ${from.length === 1 ? from[0] : `${whose} software`}, or written by ${whose} LLM. Not Hubricon's words.`;
  return { title: `${n$(n)} ${n === 1 ? "reminder" : "reminders"} from ${!from.length ? `${whose} software` : from.length === 1 ? from[0] : `${from[0]} and ${from.length === 2 ? from[1] : `${n$(from.length - 1)} others`}`}`,
    body: [top, ...kept, ...(n > kept.length ? [`And ${n$(n - kept.length)} more.`] : []), `${n === 1 ? "It is" : "Each is"} on Today.`].join("\n") };
}
