/**
 * A whole piece of software an owner has (docs/build/SOFTWARE.md): turned on, worked in, changed, taken out and put back. lib/compose.js says
 * what it is; this keeps it. All of it lives in the business's setup, so one save turns all of it on or none of it, and it counts as one.
 *
 *   setup.apps      [{ id, name, spec, on_at, by, versions: [{ spec, at, said, moves }], asked: [{ id, what }] }]
 *   setup.apps_off  [{ app, kinds, entered, taken_out, at }]      taken out: what it held waits here whole and comes back with it
 *
 *   appOf(setup, id), appsOf(setup)
 *   trialOf(inputs, spec, { rows, day })      { inputs } as they would be with it on, for a look before it is, or { say }
 *   turnOn(setup, spec, { at, day, by, rows })       { setup, id } or { say }
 *   takeOut(setup, id, { at, own }), bringBack(setup, id)
 *   workRows(spec, ont, { today })            its things as the person asking may see them, each with what is worked out: late, ends, money
 *   needing(spec, rows, today, ont)           [{ id, name, rows }] what needs somebody, a thing named once under the first that fits
 *   needsToday(inputs, { seat, today, ont })  every piece's, as Today takes them
 *   tryDraft(inputs, spec, presses, ctx)      { inputs, app, made, last }: a draft laid on a copy of their map, every press on it made again
 *   softwareAnswer(inputs, asked, ctx)        one press: { setup, log, said, undo?, id } or { say } (nothing kept)
 *
 * What someone may not see is never here: every read goes through their own map (lib/access.js veil), and a figure worked out from a hidden
 * one is hidden too. Pure: no clock, no storage, no network.
 */
import { needsOf, seatOf, veil } from "./access.js";
import { UNSURE, closest, compose, fillRows, finish } from "./compose.js";
import { defineKind, fold, mapShape, ontologyOf, ownValue, roomOf } from "./ontology.js";
import { linesOf, readSheet } from "./own_sheet.js";
import { MOST_SAID, tooLong } from "./said_most.js";
import { readChange } from "./software_change.js";

export const MAX_APPS = 20, MAX_WAS = 5, MAX_LOG = 20;
const DAY = 86400000;
export const plus = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const sayDay = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const between = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
const weekend = (iso) => [0, 6].includes(new Date(`${iso}T00:00:00Z`).getUTCDay());
const list = (x) => (Array.isArray(x) ? x : []);
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const without = (o, gone) => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => !gone.has(k)));
const only = (o, kept) => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => kept.has(k)));

export const appsOf = (setup) => list(setup?.apps).filter((a) => a?.id && a.spec?.of);
export const appOf = (setup, id) => appsOf(setup).find((a) => a.id === id) ?? null;
export const placeOf = (spec) => spec.kinds.find((k) => k.is === "place") ?? null;

// ── on, all of it or none ──
function layDown(setup, spec, { day, rows = null } = {}) {
  let next = setup ?? {};
  // the kind something links to has to be there first
  for (const k of [...spec.kinds].reverse()) {
    const was = next.kinds?.[k.id], { id: _, ...def } = k.def;
    const merged = was ? { ...was, properties: { ...was.properties, ...Object.fromEntries(Object.entries(def.properties).filter(([p, f]) => !Object.hasOwn(was.properties, p) || (f.choices && was.properties[p].choices))) },
      order: [...(was.order ?? Object.keys(was.properties)), ...def.order.filter((p) => !Object.hasOwn(was.properties, p))], links: [...(was.links ?? []), ...def.links.filter((l) => !(was.links ?? []).some((x) => x.by === l.by))] } : def;
    const r = defineKind(next, { ...merged, id: k.id });
    if (r.say) return { say: r.say };
    next = r.setup;
  }
  if (rows) {
    const entered = { ...(next.entered ?? {}) };
    let n = 0;
    for (const [kind, xs] of Object.entries(rows)) {
      const key = next.kinds[kind].key, had = new Set(list(entered[kind]).map((r) => fold(r?.[key])));
      const add = xs.filter((r) => r[key] && !had.has(fold(r[key])) && had.add(fold(r[key]))).map((r) => ({ ...r, day, by: r.by ?? "files" }));
      entered[kind] = [...list(entered[kind]), ...add]; n += add.length;
    }
    if (n > roomOf(ontologyOf({ setup: next, rows: [] }, day))) return { say: "That is more than one business can keep here. Start with fewer." };
    next = { ...next, entered };
  }
  return { setup: next };
}
export function trialOf(inputs, spec, { rows = {}, day = null } = {}) {
  const r = layDown(inputs?.setup, spec, { day, rows });
  return r.say ? r : { inputs: { ...inputs, setup: r.setup, ...(day ? { today: day } : {}) } };
}
function idFor(setup, name) {
  const base = fold(name).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "software", taken = new Set([...appsOf(setup).map((a) => a.id), ...list(setup?.apps_off).map((o) => o.app.id)]);
  for (let i = 1; ; i++) { const id = i === 1 ? base : `${base}-${i}`; if (!taken.has(id)) return id; }
}
function nameFor(setup, name) { const taken = new Set(appsOf(setup).map((a) => fold(a.name))); for (let i = 1; ; i++) { const n = i === 1 ? name : `${name} ${i}`; if (!taken.has(fold(n))) return n; } }

export function turnOn(setup, spec, { at, day, by = null, rows = {} }) {
  if (appsOf(setup).length >= MAX_APPS) return { say: `You have ${MAX_APPS} pieces of software on. Take one out first.` };
  const same = appsOf(setup).find((a) => a.spec.of === spec.of && fold(a.spec.words) === fold(spec.words));
  if (same) return { say: `${same.name} is on already.`, id: same.id };
  const r = layDown(setup, spec, { day, rows });
  if (r.say) return r;
  const name = nameFor(setup, spec.name), id = idFor(setup, name);
  const app = { id, name, spec: { ...spec, name }, on_at: at, by, versions: [], asked: spec.cannot.map(({ id: k, what }) => ({ id: k, what })) };
  return { setup: { ...r.setup, apps: [...list(setup?.apps), app] }, id, app };
}

/** The kinds only this piece brought and nothing else stands on: another piece, or a list kept on them. */
function onlyIts(setup, app, own) {
  const used = new Set([...appsOf(setup).filter((a) => a.id !== app.id).flatMap((a) => a.spec.kinds.map((k) => k.id)), ...own.map((o) => o?.tool?.of).filter(Boolean)]);
  const mine = new Set(app.spec.kinds.filter((k) => k.new && !used.has(k.id)).map((k) => k.id));
  // a kind that another one still on the map names stays, so nothing left points at nothing
  for (const [id, k] of Object.entries(setup.kinds ?? {})) if (!mine.has(id)) for (const l of k.links ?? []) mine.delete(l.to);
  return mine;
}
export function takeOut(setup, id, { at, own = [] }) {
  const app = appOf(setup, id);
  if (!app) return { say: "That one is out already." };
  const gone = onlyIts(setup, app, own);
  const off = { app, at, kinds: only(setup.kinds, gone), entered: only(setup.entered, gone), taken_out: only(setup.taken_out, gone) };
  return { setup: { ...setup, apps: list(setup.apps).filter((a) => a?.id !== id), apps_off: [...list(setup.apps_off), off], kinds: without(setup.kinds, gone), entered: without(setup.entered, gone), taken_out: without(setup.taken_out, gone) }, app, kept: Object.values(off.entered).reduce((n, x) => n + list(x).length, 0) };
}
export function bringBack(setup, id) {
  const off = list(setup?.apps_off).find((o) => o?.app?.id === id);
  if (!off) return { say: "That one isn't waiting to come back." };
  if (appsOf(setup).length >= MAX_APPS) return { say: `You have ${MAX_APPS} pieces of software on. Take one out first.` };
  const kinds = { ...(setup.kinds ?? {}) }, entered = { ...(setup.entered ?? {}) }, taken = { ...(setup.taken_out ?? {}) };
  // the same kind may have been set up again since: what it holds now stays, and what was held joins it
  for (const [kind, spec] of Object.entries(off.kinds)) {
    const now = kinds[kind];
    kinds[kind] = !now ? spec : { ...now, properties: { ...spec.properties, ...now.properties }, order: [...new Set([...(now.order ?? Object.keys(now.properties)), ...(spec.order ?? Object.keys(spec.properties))])], links: [...(now.links ?? []), ...(spec.links ?? []).filter((l) => !(now.links ?? []).some((x) => x.by === l.by))] };
    const key = kinds[kind].key, had = new Set(list(entered[kind]).map((r) => fold(r?.[key]))), twice = list(off.entered[kind]).filter((r) => had.has(fold(r?.[key])));
    entered[kind] = [...list(entered[kind]), ...list(off.entered[kind]).filter((r) => !had.has(fold(r?.[key])))];
    // two of one name can't both stand on the map: the older one waits with what was taken out, never dropped
    const waits = [...list(off.taken_out?.[kind]), ...twice.map((row) => ({ row, at: off.at, by: "owner" }))];
    if (waits.length) taken[kind] = [...list(taken[kind]), ...waits];
  }
  const name = nameFor(setup, off.app.name);
  return { setup: { ...setup, kinds, entered, taken_out: taken, apps: [...list(setup.apps), { ...off.app, name, spec: { ...off.app.spec, name } }], apps_off: list(setup.apps_off).filter((o) => o !== off) }, app: off.app };
}

// ── what is worked out on each ──
/** Hours laid over days from the one it was put on, at the hours a day its machine has. A job put on a weekday passes over the weekend. */
export function daysOf(from, hours, a_day, runs = (d) => !weekend(d)) {
  const out = [], skip = runs(from);
  let left = Math.max(0, hours || 0), d = from;
  for (let i = 0; i < 120; i++, d = plus(d, 1)) {
    if (skip && !runs(d)) continue;
    const h = a_day > 0 ? Math.min(left, a_day) : left;
    out.push({ day: d, hours: h }); left -= h;
    if (left <= 0.001) break;
  }
  return out;
}
export const cents = (n) => Math.round(n * 100) / 100;
export function hoursOf(spec, ont, name) { const place = placeOf(spec); return (place && name ? ont.get(place.id, name)?.hours_a_day : null) ?? spec.figures.day_hours ?? 8; }
export function workRows(spec, ont, { today }) {
  const r = spec.has, def = ont.kinds[spec.of];
  if (!def || ont.hides?.(spec.of)) return [];
  const hidden = (p) => Boolean(p && ont.hides?.(spec.of, p)), sees = spec.money && ![r.price, r.hours, r.bills].some(hidden);
  const rows = ont.things(spec.of).map((x) => {
    const state = r.state ? x[r.state] : null, done = Boolean(r.state && spec.done.includes(state)), hours = r.hours ? x[r.hours] : 0;
    // one planned for a day gone by and not begun can't start before today
    const start = r.day && x[r.day] ? (r.lane && !done && x[r.day] < today && state === def.choices?.[r.state]?.[0] ? today : x[r.day]) : null;
    const days = start ? daysOf(start, r.lane ? hours : 0, r.lane ? hoursOf(spec, ont, x[r.lane]) : 0, runsOf(spec)) : [], ends = days.at(-1)?.day ?? null, due = r.due ? x[r.due] : null;
    const late = !done && Boolean(due && (due < today || (r.lane && ends && ends > due)));
    const row = { key: x._key, title: String(x._title), x, state, done, days, ends, late, why_late: !late ? null : due < today ? "past" : "ends" };
    if (sees) {
      const price = x[r.price], bills = x[r.bills], rate = spec.figures.hour_usd ?? null, h = x[r.hours];
      const missing = [price == null && "its price", h == null && "its hours", bills == null && "its bills", rate == null && "what an hour costs you"].filter(Boolean);
      row.money = { price, hours: h, bills, rate, missing, made: missing.length ? null : cents(price - h * rate - bills) };
    }
    Object.assign(row, dayTells(spec, def, row, today));
    row.loose = Boolean(r.lane && r.day && !row.done && (!row.x[r.lane] || !row.x[r.day]));
    return row;
  });
  return r.lane && r.day ? inLine(rows, spec, ont) : rows;
}
/** A step that says all is well. A day gone by makes it untrue, and then it is not what is shown. */
export const WELL = /^(?:in force|good|ready|active|current|up to date|working|here|in|on the shelf)$/i, RUN_OUT = "Run out", PAST = "Past its day";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], said = (d, today) => `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}${d.slice(0, 4) === today.slice(0, 4) ? "" : `, ${d.slice(0, 4)}`}`;
/** What its days make true today: how pressing it is, in what words, and where it really stands when its own step no longer holds. */
function dayTells(spec, def, x, today) {
  const r = spec.has, v = (p) => (p ? x.x[p] ?? null : null), first = def.choices?.[r.state]?.[0], lead = spec.lead ?? {}, near = (d, n) => d >= today && between(today, d) <= n, on = (tone, tells, stands = x.state) => ({ tone, tells, stands });
  if (x.done) return on(null, null);
  const out = v(r.expires), next = v(r.next), back = v(r.holder) ? v(r.back) : null, due = v(r.due), day = v(r.day);
  if (out && out < today) return on("red", `Ran out ${said(out, today)}`, x.state == null || x.state === first || WELL.test(x.state) ? RUN_OUT : x.state);
  if (next && next < today) return on("red", `Was due ${said(next, today)}`, x.state != null && WELL.test(x.state) ? PAST : x.state);
  if (back && back < today) return on("red", `Should be back ${said(back, today)}`);
  if (due && due < today) return on("red", `Was due ${said(due, today)}`);
  if (x.late) return on("red", null);
  if (day && day < today && !r.lane && ["DROP", "VISIT"].includes(spec.sort)) return on("red", `Was for ${said(day, today)}`);
  if (spec.sort === "QUOTE" && v(r.sent) && between(v(r.sent), today) >= (lead.sent ?? 7)) return on("orange", `Sent ${between(v(r.sent), today)} days ago`);
  if (spec.sort === "QUOTE" && !v(r.sent) && v(r.asked) && between(v(r.asked), today) > (lead.asked ?? 2)) return on("orange", `Asked ${between(v(r.asked), today)} days ago`);
  if (out && near(out, lead.expires ?? 30)) return on("orange", `Runs out ${said(out, today)}`);
  if (next && near(next, lead.next ?? 14)) return on("orange", `Due ${said(next, today)}`);
  if (due && near(due, lead.due ?? 3)) return on("orange", `Due ${said(due, today)}`);
  return on(null, null);
}
/**
 * The hours laid down, once, in order, and read by everything that shows them: the plan, its bars, the picture and the sentence. Work on one
 * machine runs one after another, so what is put on a full day starts when the machine is free, and what that pushed on is kept (pushed).
 */
function inLine(rows, spec, ont) {
  const r = spec.has, lanes = new Map(), runs = runsOf(spec);
  for (const x of rows) if (!x.done && x.days.length && x.x[r.lane]) lanes.set(x.x[r.lane], [...(lanes.get(x.x[r.lane]) ?? []), x]);
  for (const [lane, xs] of lanes) {
    const a_day = hoursOf(spec, ont, lane), used = new Map(), due = (x) => (r.due && x.x[r.due]) || "9";
    for (const x of xs) x.put = x.days[0].day;
    if (!(a_day > 0)) continue;
    // by the day each was put on; on one day, what is under way first, then what is due first
    const first = def1(spec, ont);
    for (const x of xs.sort((p, q) => p.put.localeCompare(q.put) || (p.state === first) - (q.state === first) || due(p).localeCompare(due(q)))) {
      let left = x.x[r.hours] || 0, d = x.put; const days = [], off = !runs(d), alone = Math.min(left, a_day);
      x.ahead = 0;
      for (let i = 0; i < 400 && left > 0.001; i++, d = plus(d, 1)) {
        if (!runs(d) && !off) continue;
        const had = used.get(d) ?? 0, h = Math.min(left, Math.max(0, a_day - had));
        if (!days.length) x.ahead = cents(x.ahead + Math.min(had, a_day));
        if (h > 0.001) { used.set(d, had + h); left = cents(left - h); days.push({ day: d, hours: cents(h) }); }
      }
      if (days.length) { x.days = days; x.ends = days.at(-1).day; }
      x.pushed = cents(alone - (days.find((o) => o.day === x.put)?.hours ?? 0));
      if (!x.late && r.due && x.x[r.due] && x.ends > x.x[r.due]) Object.assign(x, { late: true, why_late: "ends", tone: "red", tells: null });
    }
  }
  return rows;
}
const def1 = (spec, ont) => ont.kinds[spec.of].choices?.[spec.has.state]?.[0] ?? null;
/** The days work runs: Monday to Friday until they say otherwise. */
export const runsOf = (spec) => { const on = spec.figures?.run_days ?? [1, 2, 3, 4, 5]; return (iso) => on.includes(new Date(`${iso}T00:00:00Z`).getUTCDay()); };
function passes(row, c, today) {
  const v = c.p === "_late" ? row.late : c.p === "_loose" ? row.loose : c.p === "_made" ? row.money?.made ?? null : row.x[c.p] ?? null;
  const w = typeof c.v === "string" && (c.v === "today" || /^[+-]\d+$/.test(c.v)) ? plus(today, c.v === "today" ? 0 : Number(c.v)) : c.v;
  switch (c.op) {
    case "empty": return v == null || v === "";
    case "filled": return v != null && v !== "";
    case "is": return v === w;
    case "in": return w.includes(v);
    case "not": return !w.includes(v);
    case "<": return v != null && v < w;
    case "<=": return v != null && v <= w;
    case ">": return v != null && v > w;
    case ">=": return v != null && v >= w;
    default: return false;
  }
}
export function needing(spec, rows, today, ont = null) {
  const taken = new Set(), shows = (q) => q.all.every((c) => (c.p === "_made" ? rows.some((r) => r.money) : c.p.startsWith("_") || !ont?.hides?.(spec.of, c.p)));
  return spec.needs.filter(shows).map((q) => {
    const on = rows.filter((r) => !taken.has(r.key) && q.all.every((c) => passes(r, c, today)));
    on.forEach((r) => taken.add(r.key));
    return { id: q.id, name: q.name, rows: on };
  });
}

// ── who may do what in it ──
export const mayChange = (seat) => seat.role === "owner" || seat.full;
export const mayWork = (spec, seat, kind = spec.of) => mayChange(seat) || seat.role === "manager" || (kind === spec.of && spec.floor.includes(seat.role));
export const NOT_YOURS_HERE = "Your role doesn't include that here. The owner can change it.";

/** The step a press takes a thing to next, and any other it may go to. */
export const SAD = /^(?:lost|turned down|let go|declined|rejected|denied|failed|came back|scrapped|cancell?ed)$/i;
export function stepsFrom(spec, state) {
  const all = spec.kinds[0].def.properties[spec.has.state]?.choices ?? [], i = all.indexOf(state);
  // the press offered first is the step after this one; a bad end is never it, and what goes round goes back to its first step
  const next = i < 0 ? all[0] : spec.done.includes(state) ? null : all.slice(i + 1).find((s) => !SAD.test(s)) ?? (state === all[0] ? null : spec.done.some((s) => !SAD.test(s)) ? null : all[0]);
  return { next: next === state ? null : next ?? null, rest: all.filter((s) => s !== state && s !== next) };
}
export const whenOf = (spec) => spec.has.due ?? spec.has.expires ?? spec.has.next ?? spec.has.back ?? spec.has.day ?? null;

/** Every piece as Built counts it: one line each, those on and those taken out that can be put back. */
export function softwareList(inputs, { seat, today, ont = null }) {
  const setup = inputs?.setup ?? {}, map = ont ?? veil(ontologyOf(inputs), seat), today_ = needsToday(inputs, { seat, today, ont: map });
  return { on: today_.map((t) => { const a = appOf(setup, t.app); return { id: a.id, name: a.name, words: a.spec.words ?? "", href: t.href, sort: a.spec.sort, has: map.count?.(a.spec.of) ?? map.things(a.spec.of).length, many: a.spec.many, needs: t.n, screens: a.spec.screens.map((x) => x.name) }; }),
    out: mayChange(seat) ? list(setup.apps_off).map((o) => ({ id: o.app.id, name: o.app.name, at: o.at })) : [], today: today_.filter((t) => t.n) };
}
export function needsToday(inputs, { seat, today, ont = null }) {
  const map = ont ?? veil(ontologyOf(inputs), seat);
  return appsOf(inputs?.setup).map((app) => {
    const spec = app.spec, href = `#business?app=${app.id}`, st = spec.has.state;
    if (!map.kinds[spec.of] || map.hides?.(spec.of)) return null;
    const groups = needing(spec, workRows(spec, map, { today }), today, map), when = whenOf(spec);
    const rows = groups.flatMap((g) => g.rows.map((r) => {
      const next = st && mayWork(spec, seat) ? stepsFrom(spec, r.state).next : null, day = (when && r.x[when]) || null;
      const acts = next ? [{ name: next, body: { software: { do: "set", id: app.id, of: spec.of, key: r.key, values: { [st]: next }, was: { [st]: r.state ?? null }, today } } }] : [];
      return { key: `${app.id}|${r.key}`, title: r.title, why: g.name, day, late: r.late || Boolean(day && day < today), past: Boolean(day && day < today), href: `${href}&key=${encodeURIComponent(r.key)}`, acts };
    }));
    return { app: app.id, name: app.name, href, n: rows.length, rows: rows.slice(0, 50) };
  }).filter(Boolean);
}

// ── one press ──
const line = (log, at, who, what) => [...list(log), { at, who, what }].slice(-MAX_LOG);
export const label = (p, spec = null) => spec?.labels?.[p] ?? cap(p.replace(/_usd$/, "").replace(/_/g, " "));
/** A value as this software takes it: of its type, a name matched to one of theirs where there is one, and kept as written where there isn't. */
function valueOf(kind, p, given, ont) {
  const r = ownValue(kind, p, given, { ...ont, links: {} });
  if (r.say) return { say: cap(r.say) };
  if (!Object.hasOwn(ont.links, `${kind}__${p}`)) return r;
  const there = ownValue(kind, p, given, ont);
  return there.say ? { v: r.v, loose: true } : there;
}
function nextName(one, rows, key) {
  const taken = new Set(rows.map((r) => fold(r?.[key])));
  for (let n = rows.length + 1; ; n++) { const name = `${cap(one)} ${n}`; if (!taken.has(fold(name))) return name; }
}

/** A pasted list or sheet, read as rows of the software's main kind: { rows: [{…}], blank: [say], left, had, headed } or { say }. */
export function readPaste(text, spec, ont) {
  const raw = String(text ?? "").slice(0, 400000), csv = raw.includes("\t") ? raw.split(/\r?\n/).map((l) => l.split("\t").map((c) => (/[",]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\n") : raw;
  const lines = linesOf(csv), kind = spec.of, def = ont.kinds[kind], key = def.keyProp;
  if (!lines.length) return { say: "There is nothing in that yet." };
  const sheet = lines.length > 1 ? readSheet(csv, kind, { ...ont, links: {} }) : null;
  if (sheet && !sheet.say && !sheet.asks && !sheet.notes.some((n) => /was read as the headings/.test(n)))
    return { rows: [...sheet.add, ...sheet.maybe].map((r) => r.row), blank: sheet.blank.map((b) => `Line ${b.line}: ${label(b.p, spec)} "${b.given}" ${b.say}`), left: sheet.left.length, had: sheet.same + sheet.change.length, headed: true };
  // no headings: the first is what it is called, and the rest go where only they can go
  const r = spec.has, when = whenOf(spec), place = placeOf(spec), rows = [], blank = [], seen = new Set();
  let had = 0;
  for (const l of lines) {
    const cells = l.cells.filter(Boolean), row = {}, rest = [], name = cells.shift();
    if (seen.has(fold(name)) || ont.get(kind, name)) { had++; continue; }
    seen.add(fold(name)); row[key] = name.slice(0, 200);
    for (const c of cells) {
      const st = r.state && !row[r.state] ? def.choices?.[r.state]?.find((s) => fold(s) === fold(c)) : null;
      if (st) { row[r.state] = st; continue; }
      const day = when && !row[when] && /\d/.test(c) && /[a-z/-]/i.test(c) ? ownValue(kind, when, c, ont) : null;
      if (day?.v) { row[when] = day.v; continue; }
      const who = r.customer && !row[r.customer] ? ont.get("customer", c) : null;
      if (who) { row[r.customer] = who._title; continue; }
      const on = place && r.place && !row[r.place] ? ont.get(place.id, c) : null;
      if (on) { row[r.place] = on._title; continue; }
      rest.push(c);
    }
    if (rest.length) { const words = rest.join(", "); if (r.notes) row[r.notes] = words.slice(0, 300); blank.push(`Line ${l.line}: "${words.slice(0, 60)}" ${r.notes ? "went in its notes" : "was left out"}`); }
    rows.push(row);
  }
  return { rows, blank, left: 0, had, headed: false };
}

/** New ones in their files since it was filled: orders and jobs its own rows don't hold and nobody took out. */
export function feedOf(spec, inputs, day) {
  if (!spec.fill?.from) return [];
  const key = spec.kinds[0].def.key, held = new Set([...list(inputs.setup?.entered?.[spec.of]), ...list(inputs.setup?.taken_out?.[spec.of]).map((o) => o.row)].map((r) => fold(r?.[key])));
  const fresh = { ...spec, kinds: spec.kinds.map((k) => ({ ...k, new: true })) };
  return (fillRows(fresh, ontologyOf(inputs), day)[spec.of] ?? []).filter((r) => !held.has(fold(r[key])));
}
/** What the browser may send to have a draft worked out: words, answers and changes, and nothing else. */
/** Rows made up to try it with, never kept: every one is called an example, and none carries a customer's name. */
export function exampleRows(spec, day) {
  const main = spec.kinds[0].def, r = spec.has, steps = r.state ? main.properties[r.state].choices : [], place = placeOf(spec), lanes = place ? (spec.places.length ? spec.places : [`${cap(place.one)} A`, `${cap(place.one)} B`]) : [];
  const n = r.lane ? 9 : 5, starts = [0, 1, 1, 3, 0, 2, 3, 4, 2], ends = [2, 1, 5, 9, 1, 4, 4, 6, 3], hours = [6, 12, 4, 7, 3, 5, 6, 4, 2], price = [900, 1200, 640, 1500, 380], bills = [210, 760, 150, 420, 95], whys = ["Belt", "Jam", "Belt", "No material", "Jam"];
  const runs = runsOf(spec), on = (d) => { let to = d; for (let i = 0; i < 7 && !runs(to); i++) to = plus(to, 1); return to; }, base = r.lane ? on(day) : day, before = () => { let d = plus(day, -1); for (let i = 0; i < 7 && !runs(d); i++) d = plus(d, -1); return d; }, work = (k) => { let d = base; for (let i = 0; i < k; i++) d = on(plus(d, 1)); return d; };
  const rows = Array.from({ length: n }, (_, i) => {
    const row = { [main.key]: `Example ${i + 1}`, day, by: "example" }, put = (p, v) => { if (p && main.properties[p] && v != null) row[p] = v; };
    // work on a plan is under way only on a day that has come, and done only on one gone by
    const step = r.lane ? (i === 3 ? 2 : i === 4 && base === day ? 1 : 0) : r.sign ? [0, 1, 0, 2, 2][i] : [0, 1, 0, 2, 1][i];
    put(r.state, steps[step % Math.max(1, Math.min(steps.length, 3))]); if (r.sign && i === 4) put(r.sign, "Example name");
    for (const p of [r.due, r.expires, r.next, r.back]) put(p, work(ends[i])); for (const p of [r.asked, r.reported, r.out, r.started]) put(p, plus(day, -1 - i)); if (row[r.state] === "Sent") put(r.sent, plus(day, -1)); if (r.last) put(r.last, plus(day, -90));
    // one is left for them to lay down
    if (i !== n - 1 || !r.lane) { put(r.day, !r.lane ? plus(day, 0) : i === 3 && r.state ? before() : work(starts[i])); if (place) put(r.place, lanes[[0, 1, 2, 0, 1, 2, 1, 0][i % 8] % lanes.length]); if (!place) put(r.lane, spec.people?.[i % Math.max(1, spec.people.length)] ?? null); }
    put(r.hours, hours[i]); put(r.price, price[i % 5]); put(r.bills, i === 2 ? null : bills[i % 5]); put(r.why, whys[i % 5]); put(r.long, [1.5, 0.5, 3, 2, 1][i % 5]);
    return row;
  });
  return { [spec.of]: rows, ...(place ? { [place.id]: lanes.map((l) => ({ [place.def.key]: l, day, by: "example" })) } : {}) };
}
/**
 * A draft being tried: the software laid on a copy of their map, and every press made on it so far made again there. Nothing is kept.
 * Rows from their own files where there are some, else made-up ones that go as soon as a real one is put in.
 */
export function tryDraft(inputs, spec, presses, { at, day, me }) {
  const seat = seatOf({ role: "owner" }), fill = fillRows(spec, ontologyOf(inputs), day), own = Object.values(fill).some((x) => x.length) && (fill[spec.of]?.length || list(inputs.setup?.entered?.[spec.of]).length), sent = list(presses).filter((p) => p && typeof p === "object" && PRESSES.includes(p.do)).slice(-60);
  const run = (rows, some) => { const on = turnOn({ ...(inputs.setup ?? {}), apps: [] }, spec, { at, day, rows }); if (on.say) return on; let now = { ...inputs, setup: on.setup }, last = null; for (const p of some) { last = softwareAnswer(now, { ...p, id: on.id, look: undefined }, { at, day, seat, me }); if (last.setup) now = { ...now, setup: last.setup }; } return { inputs: now, app: appOf(now.setup, on.id), last }; };
  const real = run(fill, sent.filter((p) => ["add", "rows", "paste"].includes(p.do) && (p.of ?? spec.of) === spec.of));
  if (real.say) return real;
  const made = !own && !list(real.inputs.setup.entered?.[spec.of]).length;
  // what an hour costs is theirs to say; the made-up ones use a made-up figure, so what a job made can be seen
  if (made && spec.money && spec.figures.hour_usd == null) spec = { ...spec, figures: { ...spec.figures, hour_usd: MADE_RATE } };
  return { ...run(made ? { ...fill, ...Object.fromEntries(Object.entries(exampleRows(spec, day)).filter(([k]) => !fill[k]?.length)) } : fill, sent), made };
}
export const MADE_RATE = 45;
export const PRESSES = ["add", "rows", "paste", "gone", "return", "set"];
export function draftOf(inputs, asked, day) {
  const a = asked?.answers, answers = a && typeof a === "object" && !Array.isArray(a) ? Object.fromEntries(Object.entries(a).slice(0, 6).map(([k, v]) => [String(k).slice(0, 20), String(v ?? "").slice(0, 600)])) : {};
  const changes = list(asked?.changes).filter((c) => typeof c === "string").slice(0, 12).map((c) => c.slice(0, MOST_SAID));
  const words = typeof asked?.words === "string" ? asked.words.slice(0, MOST_SAID) : "", how = { inputs, map: ontologyOf(inputs), today: day, answers, changes }, made = compose(words, how);
  // where it can't be sure what they mean, it opens on the question that settles it and is never nothing
  return answers.about ? made : made?.sure >= UNSURE ? made : closest(words, how) ?? made;
}

/** The machines nobody named go when it is turned on, but one a real row was put on. What is on the map is theirs (docs/build/SOFTWARE.md). */
function withoutGuessed(setup, spec) {
  const place = placeOf(spec), on = place && spec.has.place;
  if (!place || !spec.guessed?.length) return setup;
  const guessed = new Set(spec.guessed.map(fold)), used = new Set(list(setup.entered?.[spec.of]).map((r) => fold(r?.[on])));
  return { ...setup, entered: { ...setup.entered, [place.id]: list(setup.entered?.[place.id]).filter((r) => { const k = fold(r?.[place.def.key]); return r?.by !== "software" || !guessed.has(k) || used.has(k); }) } };
}

export function softwareAnswer(inputs, asked, { at, day, seat, me = { name: null }, people = [] }) {
  const setup = inputs?.setup ?? {}, str = (k, max = 300) => (typeof asked?.[k] === "string" ? asked[k].slice(0, max) : ""), what = str("do", 20), who = me?.name ?? seat.role, id = str("id", 60);
  const log = (w, detail) => ({ what: w, detail: { ...detail, who: seat.role, day } });
  if (["look", "on", "back", "off", "change", "earlier"].includes(what) && !mayChange(seat)) return { say: NOT_YOURS_HERE };
  if (what === "look" || what === "on") {
    const spec = draftOf(inputs, asked, day);
    if (!spec) return { say: "I can't make a piece of software from that yet. Say what you keep track of, and what you want to see." };
    if (what === "look") return { spec };
    const r = turnOn(setup, spec, { at, day, by: who, rows: fillRows(spec, ontologyOf(inputs), day) });
    if (r.say) return r;
    // what was really put in while it was being tried is kept; a press on a made-up row finds nothing here and falls away
    let tried = { ...inputs, setup: r.setup };
    for (const p of list(asked.presses).slice(0, 60)) if (p && typeof p === "object" && PRESSES.includes(p.do)) { const t = softwareAnswer(tried, { ...p, id: r.id, look: undefined }, { at, day, seat, me, people }); if (t.setup) tried = { ...tried, setup: t.setup }; }
    r.setup = withoutGuessed(tried.setup, spec);
    const gap = str("gap", 40), gaps = gap ? { gaps: list(setup.gaps).map((g) => (g?.id === gap ? { ...g, app: r.id } : g)) } : {};
    return { setup: { ...r.setup, ...gaps }, id: r.id, said: `${r.app.name} is on.`, undo: { do: "off", id: r.id }, log: log("software_on", { id: r.id, name: r.app.name, words: spec.words, kinds: spec.kinds.map((k) => k.id), asked: r.app.asked.map((x) => x.id) }) };
  }
  if (what === "back") {
    const r = bringBack(setup, id);
    return r.say ? r : { setup: r.setup, id, said: `${r.app.name} is back, with everything that was in it.`, undo: { do: "off", id }, log: log("software_back", { id, name: r.app.name }) };
  }
  const app = appOf(setup, id);
  if (!app) return { say: "That software isn't on any more." };
  const spec = app.spec, ont = veil(ontologyOf(inputs), seat), place = placeOf(spec);
  if (what === "off") {
    const r = takeOut(setup, id, { at, own: list(inputs.own) });
    return { setup: r.setup, id: null, said: `${app.name} is out. Everything entered in it is kept.`, undo: { do: "back", id }, log: log("software_off", { id, name: app.name, kept: r.kept }) };
  }
  if (what === "change") {
    if (tooLong(asked?.words)) return { say: tooLong(asked.words) };
    const words = str("words", Infinity), c = readChange(spec, words, { shape: mapShape(setup), rows: list(setup.entered?.[spec.of]), places: place ? list(setup.entered?.[place.id]) : [], today: day, people });
    if (c.say) return { say: c.say, ...(c.asked && asked.look !== true ? { setup: { ...setup, apps: setup.apps.map((a) => (a.id === id ? { ...a, asked: [...list(a.asked), { id: `said_${at}`, what: words, at }].slice(-20) } : a)) }, log: log("software_asked", { id, words }) } : {}) };
    if (asked.look === true) return { id, look: { does: c.does, spec: c.spec }, said: c.does.join(" ") };
    const r = changed(setup, app, c, { at, words });
    return r.say ? r : { ...r, log: log("software_changed", { id, name: c.spec.name, words, does: c.does }) };
  }
  if (what === "earlier") {
    const v = list(app.versions).at(-1);
    if (!v) return { say: "There is no earlier version of this one." };
    const r = changed(setup, app, { spec: v.spec, moves: v.moves ?? [], does: [] }, { at, words: "", back: true });
    return r.say ? r : { ...r, said: `${v.spec.name} is as it was before "${v.said}". Everything entered since is kept.`, log: log("software_earlier", { id, name: v.spec.name }) };
  }

  // ── the work in it ──
  const kind = str("of", 40) || spec.of, k = spec.kinds.find((x) => x.id === kind);
  if (!k || !Object.hasOwn(ont.kinds, kind) || ont.hides?.(kind) || !mayWork(spec, seat, kind)) return { say: NOT_YOURS_HERE };
  const def = ont.kinds[kind], key = def.keyProp, rows = list(setup.entered?.[kind]), r = kind === spec.of ? spec.has : {}, shut = (p) => needsOf(kind, p, ont).some((n) => !seat[n]);
  const save = (next, more = {}) => ({ ...setup, ...more, entered: { ...(setup.entered ?? {}), [kind]: next } }), first = r.state ? def.choices?.[r.state]?.[0] : null, begins = (x) => (spec.sort === "STOP" && r.long && x[r.long] != null && spec.done[0]) || first;
  const readValues = (given) => {
    const values = {}, loose = [];
    for (const [p, v] of Object.entries(given && typeof given === "object" && !Array.isArray(given) ? given : {}).slice(0, 40)) {
      if (!Object.hasOwn(def.fields, p)) return { say: "That isn't kept on this one." };
      if (shut(p)) return { say: NOT_YOURS_HERE };
      if (v == null || String(v).trim() === "") { values[p] = null; continue; }
      const x = valueOf(kind, p, v, ont);
      if (x.say) return { say: x.say, field: p };
      values[p] = x.v; if (x.loose) loose.push(x.v);
    }
    return { values, loose };
  };
  const looseSaid = (xs) => (xs.length ? ` ${xs.join(" and ")} ${xs.length === 1 ? "isn't on your map, so it's kept as you wrote it" : "aren't on your map, so they're kept as you wrote them"}.` : "");
  /** The day a step sets by itself, and what goes when a thing comes back from its end. */
  const stamped = (row, values) => {
    if (!r.state || !Object.hasOwn(values, r.state)) return values;
    const out = { ...values }, to = values[r.state], stamp = spec.stamps[to], was = spec.stamps[row?.[r.state]];
    if (stamp && !Object.hasOwn(values, stamp) && !row?.[stamp]) out[stamp] = day;
    if (was && was === r.finished && !spec.done.includes(to) && !Object.hasOwn(values, was) && row?.[was]) out[was] = null;
    if (r.holder && /^(?:here|in|on the shelf)$/i.test(to ?? "") && !Object.hasOwn(values, r.holder)) for (const p of [r.holder, r.out, r.back]) if (p && row?.[p]) out[p] = null;
    return out;
  };
  if (what === "add") {
    const v = readValues(asked.values);
    if (v.say) return v;
    if (!roomOf(ontologyOf(inputs))) return { say: "You have as many as this can hold. Take some out first." };
    if (!v.values[key]) { if (!spec.auto || kind !== spec.of) return { say: "Say what you call it.", field: key }; v.values[key] = nextName(spec.one, rows, key); }
    if (rows.some((x) => fold(x?.[key]) === fold(v.values[key]))) return { say: `There is already one called ${v.values[key]}.`, field: key };
    const start = first && !v.values[r.state] ? { [r.state]: (r.holder && v.values[r.holder] && def.choices[r.state].find((s) => /^(?:out|in use)$/i.test(s))) || begins(v.values) } : {};
    const values = stamped(null, { ...v.values, ...start }), began = r.started ?? r.reported ?? r.asked;
    if (began && !values[began]) values[began] = day;
    const row = Object.fromEntries(Object.entries(values).filter(([, x]) => x != null));
    return { setup: save([...rows, { ...row, day, by: "software", log: line([], at, who, "Added") }]), id, key: fold(row[key]), of: kind, said: `${row[key]} is in.${looseSaid(v.loose)}`, undo: { do: "gone", id, of: kind, key: fold(row[key]) }, log: log("software_added", { id, of: kind, key: row[key] }) };
  }
  // the first few typed at once: every line goes in, or none does and the line that stopped it is named
  if (what === "rows") {
    const lines = list(asked.lines).slice(0, 50).map((v, i) => ({ v, i })).filter(({ v }) => v && typeof v === "object" && Object.values(v).some((x) => String(x ?? "").trim()));
    if (!lines.length) return { say: `Put in at least one ${spec.one}.`, line: 0 };
    let now = inputs, keys = [], loose = "";
    for (const { v, i } of lines) {
      const r = softwareAnswer(now, { do: "add", id, of: kind, values: v }, { at, day, seat, me, people });
      if (r.say) return { say: r.say, line: i, ...(r.field ? { field: r.field } : {}) };
      now = { ...now, setup: r.setup }; keys.push(r.key); loose ||= r.said.split(" is in.")[1] ?? "";
    }
    return { setup: now.setup, id, of: kind, said: keys.length === 1 ? `1 ${spec.one} is in.${loose}` : `${keys.length} ${spec.many} are in.`, undo: { do: "gone", id, of: kind, keys }, log: log("software_typed", { id, of: kind, n: keys.length }) };
  }
  if (what === "paste" || what === "feed") {
    if (kind !== spec.of) return { say: "That goes in the list itself." };
    const got = what === "feed" ? { rows: feedOf(spec, inputs, day), blank: [], left: 0, had: 0 } : readPaste(str("text", 400000), spec, ont);
    if (got.say) return got;
    got.rows = got.rows.map((x) => Object.fromEntries(Object.entries(x).filter(([p]) => p === key || !shut(p))));
    if (asked.look === true) return { id, paste: { ...got, rows: got.rows.slice(0, 50), n: got.rows.length } };
    if (!got.rows.length) return { say: what === "feed" ? "Nothing new in your files." : got.had ? "Every one of those is here already." : "I couldn't read a name on any line." };
    if (got.rows.length > roomOf(ontologyOf(inputs))) return { say: "That is more than this can hold. Send fewer." };
    const add = got.rows.map((x) => ({ ...(first ? { [r.state]: begins(x) } : {}), ...x, day, by: what === "feed" ? "files" : "software", log: line([], at, who, what === "feed" ? "From your files" : "Added") }));
    return { setup: save([...rows, ...add]), id, said: `${add.length} added${what === "feed" ? " from your files" : ""}.${got.had ? ` ${got.had} ${got.had === 1 ? "was" : "were"} here already.` : ""}`, undo: { do: "gone", id, of: kind, keys: add.map((x) => fold(x[key])) }, log: log(what === "feed" ? "software_fed" : "software_pasted", { id, of: kind, n: add.length }) };
  }
  const keyed = str("key"), keys = new Set((Array.isArray(asked.keys) ? asked.keys.slice(0, 5000) : [keyed]).map((x) => fold(x))), of = kind;
  if (what === "return") {
    const outs = list(setup.taken_out?.[kind]), back = [];
    // the last one of a name taken out is the one that comes back
    for (const o of [...outs].reverse()) if (keys.has(fold(o.row?.[key])) && !rows.some((x) => fold(x?.[key]) === fold(o.row?.[key])) && !back.some((b) => fold(b.row[key]) === fold(o.row[key]))) back.unshift(o);
    if (!back.length) return { say: "That one isn't waiting to come back." };
    return { setup: save([...rows, ...back.map((o) => o.row)], { taken_out: { ...setup.taken_out, [kind]: outs.filter((o) => !back.includes(o)) } }), id, key: fold(back[0].row[key]), of, said: back.length === 1 ? `${back[0].row[key]} is back.` : `${back.length} of them are back.`, undo: { do: "gone", id, of, keys: [...keys] }, log: log("software_returned", { id, of, n: back.length }) };
  }
  if (what === "gone") {
    const out = rows.filter((x) => keys.has(fold(x?.[key])));
    if (!out.length) return { say: "That one isn't here any more." };
    if (place && kind === place.id && list(setup.entered?.[spec.of]).some((x) => out.some((o) => fold(o[key]) === fold(x?.[spec.has.place])))) return { say: `Something is still on ${out[0][key]}. Move it first.` };
    return { setup: save(rows.filter((x) => !out.includes(x)), { taken_out: { ...(setup.taken_out ?? {}), [kind]: [...list(setup.taken_out?.[kind]), ...out.map((row) => ({ row, at, by: seat.role }))] } }), id, of, said: out.length === 1 ? `${out[0][key]} is out, and kept.` : `${out.length} of them are out, and kept.`, undo: { do: "return", id, of, keys: [...keys] }, log: log("software_gone", { id, of, n: out.length }) };
  }
  if (what !== "set") return { say: "Not here." };
  const row = rows.find((x) => fold(x?.[key]) === fold(keyed));
  if (!row) return { say: "That one isn't here any more.", stale: true };
  const v = readValues(asked.values);
  if (v.say) return v;
  if (Object.hasOwn(v.values, key)) return { say: "Its name stays as it is.", field: key };
  // two people on one: a value somebody changed since this was drawn is never written over unseen
  const same = (a, b) => fold(String(a ?? "")) === fold(String(b ?? ""));
  for (const [p, w] of Object.entries(asked.was && typeof asked.was === "object" ? asked.was : {})) if (Object.hasOwn(v.values, p) && !same(row[p], w) && !same(row[p], v.values[p])) return { stale: true, say: `Someone changed ${row[key]} since this was drawn: ${label(p, spec).toLowerCase()} is ${row[p] ?? "empty"} now. Nothing was changed.` };
  const by = Number(asked.more?.by), mp = asked.more?.p, more = typeof mp === "string" && Object.hasOwn(def.fields, mp) && def.fields[mp].type === "number" && by > 0 && by < 1e6 && !shut(mp) ? { [mp]: cents((Number(row[mp]) || 0) + by) } : {};
  const values = asked.undo === true ? v.values : stamped(row, { ...v.values, ...more }), changes = Object.entries(values).filter(([p, x]) => (row[p] ?? null) !== x);
  if (!changes.length) return { say: "It says that already." };
  const next = { ...row };
  for (const [p, x] of changes) if (x == null) delete next[p]; else next[p] = x;
  // a figure somebody may not see is never in the history everybody reads
  next.log = line(row.log, at, who, changes.map(([p, x]) => (p === r.state ? String(x) : `${label(p, spec)}${needsOf(kind, p, ont).length ? " changed" : `: ${x ?? "cleared"}`}`)).join(", ").slice(0, 200));
  const [p1] = changes[0];
  return { setup: save(rows.map((x) => (x === row ? next : x))), id, key: fold(row[key]), of, said: `${row[key]}: ${changes.filter(([p]) => p1 !== r.state || p === p1).slice(0, 3).map(([p, x]) => (p === r.state || p === r.lane ? x ?? `off the ${label(p, spec).toLowerCase()}` : `${label(p, spec).toLowerCase()} ${x == null ? "cleared" : def.fields[p].type === "date" ? sayDay(x) : needsOf(kind, p, ont).length || String(x).length > 40 ? "kept" : x === true ? "yes" : x === false ? "no" : x}`)).join(", ")}.${looseSaid(v.loose)}`,
    undo: { do: "set", id, of, key: fold(row[key]), undo: true, values: Object.fromEntries(changes.map(([p]) => [p, row[p] ?? null])), was: Object.fromEntries(changes) }, log: log("software_set", { id, of, key: row[key], changed: changes.map(([p]) => p) }) };
}

/** A change kept: the parts, the kind, and what was entered moved along with it. The version before stays, with how to move it back. */
function changed(setup, app, { spec, moves = [], does }, { at, words, back = false }) {
  const next = JSON.parse(JSON.stringify(finish(spec))), of = next.of, main = next.kinds[0].def, had = setup.kinds?.[of], entered = { ...(setup.entered ?? {}) }, undo = [];
  for (const m of moves) {
    if (m.op === "choice") { entered[of] = list(entered[of]).map((r) => (fold(r?.[m.p]) === fold(m.from) ? { ...r, [m.p]: m.to } : r)); undo.unshift({ op: "choice", p: m.p, from: m.to, to: m.from }); }
    if (m.op === "place" && !list(entered[m.of]).some((r) => fold(r?.[m.key]) === fold(m.v))) { entered[m.of] = [...list(entered[m.of]), { [m.key]: m.v, by: "software", day: String(at).slice(0, 10) }]; undo.unshift({ op: "unplace", of: m.of, key: m.key, v: m.v }); }
    // taken back only while nothing stands on it: what somebody has put there since is never left without its place
    if (m.op === "unplace" && !list(entered[of]).some((r) => fold(r?.[next.has.place ?? next.has.lane]) === fold(m.v))) entered[m.of] = list(entered[m.of]).filter((r) => fold(r?.[m.key]) !== fold(m.v));
    if (m.op === "fill") for (const key of m.keys) {
      let was = null;
      entered[m.of] = list(entered[m.of]).map((r) => { if (fold(r?.[m.key]) !== key) return r; was = r[m.p] ?? null; const { [m.p]: _, ...left } = r; return m.v == null ? left : { ...left, [m.p]: m.v }; });
      undo.unshift({ op: "fill", of: m.of, key: m.key, keys: [key], p: m.p, v: was });
    }
  }
  const st = next.has.state;
  // a step no longer on the list that something still stands on stays on it, so nothing entered loses its place
  if (st) { const on = main.properties[st].choices, held = [...new Set(list(entered[of]).map((r) => r?.[st]).filter((v) => v && !on.some((c) => fold(c) === fold(v))))]; if (held.length) main.properties[st] = { ...main.properties[st], choices: [...on, ...held].slice(0, 20) }; }
  // the map only gains from a change: what was kept before stays on the kind, whether this software shows it or not
  const properties = { ...(had?.properties ?? {}), ...Object.fromEntries(Object.entries(main.properties).filter(([p, f]) => f.choices || !had?.properties?.[p])) };
  let now = { ...setup, entered };
  const place = placeOf(next);
  for (const [id, def] of [...(place ? [[place.id, { ...setup.kinds[place.id], properties: { ...place.def.properties, ...setup.kinds[place.id].properties }, order: [...new Set([...(setup.kinds[place.id].order ?? []), ...place.def.order])] }]] : []), [of, { ...had, properties, order: [...new Set([...(had?.order ?? []), ...main.order])], links: [...(had?.links ?? []), ...main.links.filter((l) => !(had?.links ?? []).some((x) => x.by === l.by))] }]]) {
    const r = defineKind(now, { ...def, id });
    if (r.say) return { say: r.say };
    now = r.setup;
  }
  const versions = back ? list(app.versions).slice(0, -1) : [...list(app.versions), { spec: app.spec, at, said: words, moves: undo }].slice(-MAX_WAS);
  return { setup: { ...now, apps: setup.apps.map((a) => (a.id === app.id ? { ...app, name: next.name, spec: next, versions, changed_at: at } : a)) }, id: app.id, said: does.join(" "), undo: back ? null : { do: "earlier", id: app.id } };
}
