/**
 * What a piece's code may read and save (docs/build/BUILDER.md, section 3). Everything here is decided from the manifest the server stored, the
 * person's own seat and the map as that person may see it; nothing the code says about itself is used.
 *
 *   worldOf({ map, seat, manifest, others, entries, me, day, at, zone, newKey, draft, numbers, given, owned })
 *       .read(ask), .readAll([ask, ...])    { rows, total, page, pages, from } ; refusals throw Refused
 *       .onToday(days)                      what its lines for Today say to this person in the next days: { lines: [{ day, name, says }], cant }, each at the first day it holds
 *       .match(kind, where)                 every thing of a kind these conditions let through, as it was entered: for reminders (lib/built/remind.js)
 *       .save([op, ...])                    works it out on a copy; { rows, changes, said }: nothing is kept here
 *       .save(ops, { brought: true }), .brought(kind, property, numbers), .next(kind, property, numbers, n)    for the owner's own sheet alone (lib/built/sheet.js):
 *                                           numbers they had given before are kept as they are, and the next one Hubricon gives is past them all
 *       .save(ops, { sheet: true })         a sheet's own save: an op may say `wrote`, { property: the words that stood there and can't be read }. They go with
 *                                           the entry until that property is given a value, and a row has them as as_written
 *       .save(ops, { yes })                 the rules (./rules.js) the person was asked about and said yes to, by their words. Refused with code "rule", "ask" or "role" carries `ops`,
 *                                           which changes it was, and an "ask" has `asks: [{ say, on }]`
 *       .save(ops, { way })                 the way they came in: "hand" unless said, "sheet" with its name in `from`, "claude" through the connector, "code" for
 *                                           what a draft's own code saved with nobody pressing (lib/built/came.js). What an example goes by is free to anybody else
 *       .replay([[op, ...], ...])           what was tried on a draft, put back on the copy in the same order
 *       .history(saves)                     what this person may know of who changed what: [{ at, by, did, sign, title, key, undo, what: [{ property, name, type, money, was, now }] }]
 *       .change                             { expect, puts, changes, numbers } for the store's commit, of what was saved so far
 *   numbers: the next number of each kind that has them, { "job/number": 1043 }: given on the server and never twice
 *
 * map: already as this person may see it (lib/access.js veil). Conditions, sorting and sums run on what is left after that and after the
 * manifest's own cut, so neither a refusal, a sort nor a count gives away a value the person or the piece may not see.
 */
import { dayAndTime, isStamp, withTime, wordsIn } from "../day_time.js";
import { fold } from "../ontology.js";
import { dollars, keptSaid, placesOf, rounded, workedSaid } from "./amount.js";
import { sourcesOf } from "./sources.js";
import { AN_EXAMPLE, CLAUDE, asTheirs, isExample, laid } from "./came.js";
import { closed } from "./signs.js";
import { ROLES } from "../access.js";
import { holderOf, sideOf } from "./rules.js";
import { addDays, dayOf, whereOf } from "./where.js";
import { dayShort, hoursBetween, isTime, msOf, stampAt, timeOf, timeWords } from "./time.js";
import { bookMoney } from "./book_money.js";
import { hiddenOf, leftIn, tellsFigure } from "./hidden.js";
import { byCode, called, COPIED, fromSaid, hiddenTag, notedOf, noteIn, noteOf, numberName, sourceSaid, tagOf, STAMPS, stillMoney, titleOf, conditionSay, inDollars, inWords, isMoney, isTotal, marksOf, mayDo, maySign, signFields, readsOf, shapeOf, theOne } from "./manifest.js";

export class Refused extends Error { constructor(say, code = "refused", more = {}) { super(say); Object.assign(this, { name: "Refused", say, code }, more); } }
export const MOST = { asks: 12, rows: 2000, ops: 50, chars: 100_000, linked: 50, text: 4000 };
/** A mean as fine as what it is of, and never coarser than a hundredth. */
const asFine = (mean, xs) => rounded(mean, Math.min(10, xs.reduce((d, x) => Math.max(d, placesOf(x)), 2)));
const ASK = ["kind", "fields", "where", "sort", "group", "linked", "limit", "page"], OP = ["do", "kind", "key", "values", "was", "sign"], GROUP = ["by", "count", "sum", "avg", "min", "max", "hours"];
const own = (o, k) => typeof k === "string" && Object.hasOwn(o ?? {}, k), isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
/** With no code it is the piece's own code that asked wrongly: "asked", its writer's to read, ids and all. A screen says it in other words (assets/made.js). */
const no = (say, code = "asked") => { throw new Refused(say, code); }, no_ = (say, code, more) => { throw new Refused(say, code, more); };
const SHUT = "hidden here";
/** Of boxes that say the same thing: this many are named beside what repeats them. */
const SOURCES = 4;
const list = (xs) => xs.join(", ");
const weekOf = (iso) => addDays(iso, -((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7));

export function worldOf({ map, seat, manifest, others = [], entries = [], me = {}, day, at = null, zone = "America/Chicago", newKey = (n) => `try${n}`, numbers = {}, given = {}, draft = false, owned = null }) {
  const shape = shapeOf(map, [...others, manifest]), reads = readsOf(manifest), hides = (k, p = null, entry = null) => shape.hides(seat, k, p, entry);
  // saved while its piece could see a cost or a price: said on the entry, so no later version shows it to somebody who may not
  const books = marksOf(manifest, shape, { draft }), words = books.filter((x) => x.startsWith("words:")), marked = (e, by = books) => (by.length ? { ...e, books: [...new Set([...(e.books ?? []), ...by])] } : e);
  // taken out, signed or renamed along: in a draft that too says what could be read, until it goes on (built_kinds)
  const isBuilt = (k) => shape.kinds[k]?.built === true;
  const held = new Map(), first = new Map();   // `kind/key` -> the entry as it stands on this copy, and as it stood before any save here
  for (const e of entries) { held.set(`${e.kind}/${e.key}`, e); first.set(`${e.kind}/${e.key}`, e); }
  let made = 0;
  const followed = new Set();   // changed only because what they name was renamed
  const standing = (k) => [...held.values()].filter((e) => e.kind === k && !e.gone);
  // a kind's names, folded, each with its keys, and how many were ever entered: a sheet of thousands asks of every line (lib/built/sheet.js)
  const names = new Map(), namesOf = (k) => { if (!names.has(k)) { const at = new Map(), all = [...held.values()].filter((e) => e.kind === k); names.set(k, { at, n: all.filter((e) => !isExample(e)).length }); for (const e of all) if (!e.gone) goesBy(at, e); } return names.get(k); };
  const goesBy = (at_, e) => { const f = fold(e.name); (at_.get(f) ?? at_.set(f, new Set()).get(f)).add(e.key); };

  /** What of a kind this piece reads: its declared properties, with what each is. */
  const fieldsOf = (k) => { if (!own(reads, k)) no(`This piece doesn't read ${inWords(k)}. Put it in reads, in manifest.json. It reads ${list(Object.keys(reads)) || "nothing yet"}.`, "undeclared"); if (!own(shape.kinds, k)) no(owned && !own(owned, k) ? `${inWords(k).replace(/^./, (c) => c.toUpperCase())} is no longer on the map. What was kept on it is kept, and shows here once it is back.` : "This shows something another piece kept, and that one is taken out. Put that one back, or ask your LLM to change this one.", "gone"); const all = shape.propertiesOf(k); return { ...Object.fromEntries(reads[k].filter((p) => own(all, p)).map((p) => [p, all[p]])), ...(isBuilt(k) ? { ...STAMPS, ...signFields(shape.kinds[k]) } : {}) }; };
  const rowOf = (k, x, fields) => {
    if (!isBuilt(k)) { const r = { key: x._key, title: x._title }; for (const p of Object.keys(fields)) r[p] = x[p] ?? null;
      // what its box said that is no day ("ASAP"), and the time beside one (lib/day_time.js): shown by the page like those of what it keeps itself
      const beside = Object.keys(fields).filter((p) => x._wrote?.[p] && !hides(k, p, x)).map((p) => [p, wordsIn(x, p) ?? (isStamp(withTime(x, p)) ? dayAndTime(withTime(x, p)) : null)]).filter(([, w]) => w); if (beside.length) r.as_written = Object.fromEntries(beside); return r; }
    const r = { key: x.key, title: hides(k) ? null : x.name };
    const signed = Object.fromEntries(Object.keys(shape.kinds[k].signs ?? {}).flatMap((s) => [[`${s}_by`, x.signed?.[s]?.by ?? null], [`${s}_at`, x.signed?.[s]?.at ?? null]]));
    for (const p of Object.keys(fields)) r[p] = p === "by" ? x.by ?? null : p === "day" ? x.day ?? null : own(signed, p) ? signed[p] : hides(k, p, x) ? null : x.row[p] ?? null;
    const wrote = Object.entries(x.wrote ?? {}).filter(([p, words]) => own(fields, p) && !shape.hidesWords(seat, k, p, words, x)); if (wrote.length && !hides(k)) r.as_written = Object.fromEntries(wrote);
    // a box that holds money this person may not see isn't an empty one: the kit says so (built-kit.js). No property can have a name with a space in it
    const shut = Object.keys(fields).filter((p) => x.row[p] != null && !hides(k, p) && hides(k, p, x)); if (shut.length) r[SHUT] = shut;
    return r;
  };
  const rowsOf = (k) => { const fields = fieldsOf(k); if (hides(k)) return []; return (isBuilt(k) ? standing(k) : map.things(k)).map((x) => rowOf(k, x, fields)); };
  const titled = new Map();
  /** The thing of a kind that goes by this name. */
  const named = (k, name) => {
    if (name == null || name === "" || !own(shape.kinds, k)) return null;   // or its kind was taken out with the piece that kept it
    if (isBuilt(k)) { const [key] = namesOf(k).at.get(fold(name)) ?? []; return key === undefined ? null : held.get(`${k}/${key}`); }
    if (!titled.has(k)) titled.set(k, new Map(map.things(k).map((x) => [fold(x._title), x])));
    return titled.get(k).get(fold(name)) ?? null;
  };

  /** What a link of an entry names: the very thing it named when it was written, where that was kept (tied, below), and never another by the same name since. */
  const namedBy = (e, p, to) => { if (!e) return null; const key = e.ties?.[p]; if (!key) return named(to, e.row[p]); const x = held.get(`${to}/${key}`); return x && !x.gone && !hides(to) ? x : null; };

  const clock = { zone, now: at == null ? Date.parse(`${day}T12:00Z`) : Date.parse(at), day };
  const { valueFor, holds, passes } = whereOf(clock);
  const byValue = (a, b) => (a === b ? 0 : a == null ? 1 : b == null ? -1 : isTime(a) && isTime(b) ? msOf(a) - msOf(b) : typeof a === "string" && typeof b === "string" ? a.localeCompare(b, "en", { numeric: true }) : a < b ? -1 : 1);
  const sorted = (rows, sort, has) => {
    if (sort == null) return rows;
    const by = (Array.isArray(sort) ? sort : [sort]).map((s) => { if (typeof s !== "string") no('sort is "property" or "-property", or a list of them.'); const p = s.replace(/^-/, ""); if (!has(p)) no(`sort: there is no ${p} to sort by.`); return { p, down: s.startsWith("-") }; });
    // an empty value comes last both ways
    return [...rows].sort((a, b) => { for (const { p, down } of by) { const c = byValue(a[p], b[p]); if (c) return down && a[p] != null && b[p] != null ? -c : c; } return 0; });
  };
  const paged = (rows, ask) => {
    const whole = (v, or, max, at_) => { if (v === undefined) return or; if (!Number.isInteger(v) || v < 1 || v > max) no(`${at_} is a whole number from 1 to ${max}.`); return v; };
    const limit = whole(ask.limit, 200, MOST.rows, "limit"), page = whole(ask.page, 1, 100000, "page");
    return { rows: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / limit)) };
  };
  /** The file each thing asked for comes from. file: the one true of all of it, or null when there is more than one. */
  const from = (k, props) => {
    if (isBuilt(k)) {
      // what a spreadsheet of theirs brought says which one
      const its = [...held.values()].filter((e) => e.kind === k && !e.gone), names = [...new Set(its.filter((e) => e.came?.way === "sheet" && e.came.name).map((e) => e.came.name))], some = names.length > 3 ? [...names.slice(0, 3), `${names.length - 3} more`] : names, typed = !names.length || its.some((e) => e.came?.way !== "sheet"), all = [...some, ...(typed ? ["entered in Hubricon"] : [])];
      return { file: all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all.at(-1)}` : all[0], as_of: day };
    }
    const now = map.now?.get(k); if (now) return { file: now.name, as_of: day };
    const { file, of } = sourcesOf(map, k, props.length ? props : Object.keys(fieldsOf(k)));
    return { file, as_of: map.asOf ?? null, of };
  };

  function read(ask) {
    if (!isObject(ask)) no("A read is { kind, fields, where, sort, group, linked, limit, page }.");
    const odd = Object.keys(ask).find((k) => !ASK.includes(k));
    if (odd) no(`"${odd}" isn't part of a read. The parts are ${list(ASK)}.`);
    const k = ask.kind;
    if (typeof k !== "string") no("A read names its kind.");
    const fields = fieldsOf(k), hidden = Object.keys(fields).filter((p) => !STAMPS[p] && hides(k, p)), where = ask.where === undefined ? [] : Array.isArray(ask.where) ? ask.where : [ask.where];
    if (where.length > 20) no("where: at most 20 conditions.");
    const at_ = { ...fields, key: { type: "text" }, title: { type: "text" } };
    for (const [i, c] of where.entries()) { const s = conditionSay(c, at_, `where[${i}]`); if (s) no(`${s}${isObject(c) && !own(at_, c.property) ? " Those are the ones this piece declares." : ""}`); }
    let rows = rowsOf(k).filter((r) => where.every((c) => holds(r, c, at_[c.property])));
    if (ask.group !== undefined) {
      if (ask.fields !== undefined || ask.linked !== undefined) no("A grouped read has no fields or linked: it gives back the groups.");
      return { ...paged(sorted(grouped(rows, ask.group, at_), ask.sort, () => true), ask), hidden, from: from(k, inGroup(ask.group).filter((p) => own(fields, p))) };
    }
    rows = sorted(rows, ask.sort, (p) => own(at_, p));
    if (ask.fields !== undefined && (!Array.isArray(ask.fields) || ask.fields.some((p) => !own(at_, p)))) no(`fields lists some of ${list(Object.keys(at_))}.`);
    const out = paged(rows, ask);
    if (ask.linked !== undefined) out.rows = linkedTo(k, out.rows, ask.linked);
    if (ask.fields !== undefined) out.rows = out.rows.map((r) => ({ key: r.key, title: r.title, ...Object.fromEntries(ask.fields.map((p) => [p, r[p]])), ...writtenOf(r, ask.fields), ...(r.linked ? { linked: r.linked } : {}) }));
    return { ...out, hidden, from: from(k, (ask.fields ?? Object.keys(fields)).filter((p) => own(fields, p))) };
  }

  const writtenOf = (r, ps) => { const some = Object.entries(r.as_written ?? {}).filter(([p]) => ps.includes(p)), shut = (r[SHUT] ?? []).filter((p) => ps.includes(p)); return { ...(some.length ? { as_written: Object.fromEntries(some) } : {}), ...(shut.length ? { [SHUT]: shut } : {}) }; };
  const inGroup = (g) => [...new Set([...[g.by ?? []].flat().map((b) => String(b).split(":")[0]), ...["sum", "avg", "min", "max", "hours"].flatMap((how) => [g[how] ?? []].flat())])];
  function grouped(rows, g, fields) {
    if (!isObject(g)) no("group is { by, count, sum, avg, min, max, hours }.");
    const odd = Object.keys(g).find((x) => !GROUP.includes(x));
    if (odd) no(`group.${odd} isn't part of a group. The parts are ${list(GROUP)}.`);
    const by = (g.by === undefined ? [] : Array.isArray(g.by) ? g.by : [g.by]).map((b) => {
      const [p, cut] = String(b).split(":");
      if (!own(fields, p)) no(`group.by: there is no ${p}. There is ${list(Object.keys(fields))}.`);
      if (cut !== undefined && !(["week", "month", "year"].includes(cut) && ["date", "time"].includes(fields[p].type)) && !(cut === "day" && fields[p].type === "time")) no(`group.by: "${b}" is a date with :week, :month or :year, or a time with one of those or :day.`);
      return { name: String(b), of: (r) => { const v = r[p]; return v == null || !cut ? v ?? null : cut === "week" ? weekOf(v.slice(0, 10)) : v.slice(0, cut === "day" ? 10 : cut === "month" ? 7 : 4); } };
    });
    if (by.length > 3) no("group.by: at most 3.");
    const sums = [];
    for (const how of ["sum", "avg", "min", "max"]) for (const p of g[how] === undefined ? [] : Array.isArray(g[how]) ? g[how] : [g[how]]) {
      if (!own(fields, p) || (["sum", "avg"].includes(how) && fields[p].type !== "number") || !["number", "date", "time"].includes(fields[p].type)) no(`group.${how}: ${p} isn't a number this piece reads.`);
      sums.push({ how, p, name: `${how}_${p}` });
    }
    const span = g.hours; if (span !== undefined && (!Array.isArray(span) || span.length !== 2 || span.some((p) => !own(fields, p) || fields[p].type !== "time"))) no('group.hours is two times this piece reads: ["came", "left"].');
    const groups = new Map();
    for (const r of rows) { const vs = by.map((b) => b.of(r)), id = JSON.stringify(vs.map((v) => (typeof v === "string" ? fold(v) : v))); if (!groups.has(id)) groups.set(id, { vs, rows: [] }); groups.get(id).rows.push(r); }
    return [...groups.values()].map(({ vs, rows: rs }) => {
      const out = Object.fromEntries(by.map((b, i) => [b.name, vs[i]]));
      out.count = rs.length;
      for (const { how, p, name } of sums) {
        const xs = rs.map((r) => r[p]).filter((v) => v != null), sum = how === "sum" || how === "avg" ? xs.reduce((t, v) => t + v, 0) : null;
        // none of them says: that is not a nought
        out[name] = !xs.length ? null : how === "sum" ? Math.round(sum * 1e6) / 1e6 : how === "avg" ? asFine(sum / xs.length, xs) : xs.reduce((a, v) => ((how === "min" ? byValue(v, a) < 0 : byValue(v, a) > 0) ? v : a));
      }
      if (span) { const hs = rs.map((r) => hoursBetween(r[span[0]], r[span[1]])).filter((n) => n != null); out.hours = hs.length ? Math.round(hs.reduce((t, n) => t + n, 0) * 1e6) / 1e6 : null; }
      return out;
    });
  }

  /** linked: { name: [properties] | true }. A name is one of the map's links from this kind, or a property of a kind a piece brought that names another. */
  function linkedTo(k, rows, asked) {
    if (!isObject(asked)) no("linked is { link: [properties] }.");
    const names = isBuilt(k) ? shape.kinds[k].links ?? {} : Object.fromEntries(map.linksOf(k).filter((l) => !isBuilt(l.to)).map((l) => [l.link, l.to]));
    const wants = Object.entries(asked).map(([name, ps]) => {
      if (!own(names, name)) no(`linked: ${inWords(k)} has no link ${name}. It has ${Object.entries(names).filter(([, to]) => own(reads, to)).map(([n, to]) => `${n} (${to})`).join(", ") || "none to a kind this piece reads"}.`);
      const to = names[name], fields = fieldsOf(to);
      if (ps !== true && (!Array.isArray(ps) || ps.some((p) => !own(fields, p)))) no(`linked.${name} is true, or some of ${list(Object.keys(fields))}.`);
      return { name, to, fields: ps === true ? fields : Object.fromEntries(ps.map((p) => [p, fields[p]])) };
    });
    return rows.map((r) => ({ ...r, linked: Object.fromEntries(wants.map(({ name, to, fields }) => {
      if (hides(to)) return [name, []];
      const found = isBuilt(k) ? [namedBy(held.get(`${k}/${r.key}`), name, to)].filter(Boolean) : map.linked(map.get(k, r.key), name);
      return [name, found.slice(0, MOST.linked).map((x) => rowOf(to, x, fields))];
    })) }));
  }

  // ── Today ──
  /** A total over what goes with each thing, as one of its conditions. What this person may not see adds up to nothing known, and holds for nobody. */
  function totalled(c) {
    const fields = fieldsOf(c.kind), by = new Map(), field = c.sum ? fields[c.sum] : { type: "number" }, looked = [...new Set([c.sum, c.by, ...(c.where ?? []).flatMap((w) => [w.property, w.value?.property])].filter(Boolean))], blind = hides(c.kind) || looked.some((p) => hides(c.kind, p) || standing(c.kind).some((x) => hides(c.kind, p, x)));
    for (const x of hides(c.kind) ? [] : standing(c.kind)) { const r = rowOf(c.kind, x, fields), k = x.ties?.[c.by] ? `\n${x.ties[c.by]}` : fold(String(r[c.by] ?? "")); if (k) by.set(k, [...(by.get(k) ?? []), r]); }
    const of = (r, on) => { const rows = [...(by.get(`\n${r.key}`) ?? []), ...(by.get(fold(String(r.title ?? ""))) ?? [])].filter((x) => (c.where ?? []).every((w) => passes(x, w, fields[w.property], on))); return c.sum ? Math.round(rows.reduce((t, x) => t + (x[c.sum] ?? 0), 0) * 1e6) / 1e6 : rows.length; };
    const beside = (n, v) => ({ "=": n === v, "!=": n !== v, "<": n < v, "<=": n <= v, ">": n > v, ">=": n >= v })[c.op];
    return { field, of, holds: (r, on) => { const v = typeof c.value === "number" ? c.value : r[c.value.property] ?? null; return !blind && v !== null && beside(of(r, on), v); } };
  }
  const moneyWords = (f, v, kept = true) => { return isMoney(f) && inDollars(f) ? dollars(v, { kept }) : `${(kept ? keptSaid : workedSaid)(v)}${isMoney(f) && f.unit ? ` ${f.unit}` : ""}`; };
  const shown = (f, v, p, def = null) => (v == null || v === "" ? `(no ${called(def, p)})` : f.type === "date" ? dayShort(v, day) : f.type === "time" ? `${v.slice(0, 10) === day ? "" : `${dayShort(v.slice(0, 10), day)}, `}${timeWords(v)}` : f.type === "number" ? moneyWords(f, v) : typeof v === "boolean" ? (v ? "yes" : "no") : String(v));
  /**
   * What the manifest's rules for Today say to this person, now and in the days to come: worked out here from what is entered, never by the piece's code.
   * lines, soonest first, and cant: the rules nobody can work out as things stand (what they add up is kept by a piece that was taken out).
   * A rule that turns on something this person may not see says nothing to them: "no fee" would be untrue, and a line that comes and goes would tell it.
   */
  function onToday(days = 30) {
    const out = [], cant = [];
    for (const [rule, t] of manifest.today.entries()) {
      const gone = t.when.filter(isTotal).find((c) => !own(shape.kinds, c.kind)); if (gone) { cant.push({ rule, title: t.title, why: "it adds up something another piece kept, and that one is taken out" }); continue; }
      const fields = fieldsOf(t.kind), sums = t.when.filter(isTotal).map(totalled), plain = t.when.filter((c) => !isTotal(c));
      const uses = [...new Set([...plain.map((c) => c.property), ...t.when.filter((c) => isObject(c.value)).map((c) => c.value.property), ...[...t.title.matchAll(/\{(\w+)\}/g)].map((m) => m[1]), t.day])].filter((p) => own(fields, p)), unseen = (x = null) => uses.some((p) => hides(t.kind, p, x)); if (hides(t.kind) || unseen()) continue;
      for (const x of standing(t.kind)) if (!unseen(x)) for (const r of [rowOf(t.kind, x, fields)]) for (let n = 0; n <= days; n += 1) {
        const on = addDays(day, n); if (!plain.every((c) => passes(r, c, fields[c.property], on)) || !sums.every((s) => s.holds(r, on))) continue;
        out.push({ day: on, on: n ? dayShort(on, day) : "Today", rule, kind: t.kind, key: r.key, name: hides(t.kind, shape.kinds[t.kind].title, x) ? x.name : titleOf(shape.kinds[t.kind], x), by: t.day ? r[t.day] : null, says: t.title.replace(/\{(\w+)\}/g, (_, p) => (p === "total" && sums.length ? moneyWords(sums[0].field, sums[0].of(r, on), false) : shown(fields[p], r[p], p, shape.kinds[t.kind]))) }); break;
      }
    }
    return { lines: out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)), cant };
  }

  const match = (k, where) => { const fields = fieldsOf(k); return standing(k).filter((e) => { const r = rowOf(k, e, fields); return where.every((c) => holds(r, c, fields[c.property])); }).map((e) => ({ key: e.key, name: titleOf(shape.kinds[k], e), row: e.row, day: e.day, entry: e })); };

  // ── saving ──
  let fromSheet = false;
  const valueIn = (k, p, v) => {
    const f = shape.kinds[k].fields[p], what = theOne(shape.kinds[k], p).replace(/^t/, "T");
    if (v === null || v === undefined || v === "") return null;
    if (f.type === "yes/no") { if (typeof v === "boolean") return v; if (/^(yes|true|on)$/i.test(v)) return true; if (/^(no|false|off)$/i.test(v)) return false; no(`${what} is yes or no.`, "value"); }
    if (f.type === "number") { const n = typeof v === "string" && /^\s*-?\d{1,15}(\.\d+)?\s*$/.test(v) ? Number(v) : v; if (typeof n !== "number" || !Number.isFinite(n) || Math.abs(n) > 1e15) no(`${what} is a number.`, "value"); return n; }
    if (f.type === "date") { const d = dayOf(v, day); if (!d) no(`${what} is a day, written like ${day}.`, "value"); return d; }
    if (f.type === "time") { const t = timeOf(v, clock); if (t?.say) no(t.say, "value"); if (!t) no(`${what} is a time: "now", "14:30" for today, or "${day}T14:30".`, "value"); return t; }
    if (!["string", "number"].includes(typeof v)) no(`${what} is words.`, "value");
    const t = String(v).replace(/\u0000/g, "").trim();
    if (t.length > MOST.text) no(`${what} is at most ${MOST.text} characters.`, "value");
    if (!t) return null;
    if (f.choices) return f.choices.find((c) => fold(c) === fold(t)) ?? no(`${what} is one of ${list(f.choices)}.`, "value");
    const to = shape.kinds[k].links?.[p], hit = to && !hides(to) ? named(to, t) : null;
    if (hit) return hit._title ?? hit.name;   // the name as it stands on the map, whatever way it was typed
    // its key where its name belongs: kept, it would name nothing at all. A sheet's words are the owner's, whatever they look like
    const by = to && !fromSheet && own(shape.kinds, to) && !hides(to) ? (isBuilt(to) ? held.get(`${to}/${t}`) : map.things(to).find((x) => x._key === t)) : null, its = by && !by.gone ? by._title ?? by.name : null;
    if (its) no(`${what} goes by name, and "${t}" is a key. Send row.title of that ${shape.kinds[to].name.toLowerCase()}, not row.key: "${its}".`);
    return t;
  };
  const others_ = (k, name, key) => [...(namesOf(k).at.get(fold(name)) ?? [])].filter((x) => x !== key).map((x) => held.get(`${k}/${x}`)), free = (k, name, key, over = false) => others_(k, name, key).every((e) => over && isExample(e));
  /** In a draft each link keeps the key of the thing it named when it was written: names change there, and are given again (lib/built/tried.js). */
  const tied = (e, was) => {
    const { ties: had = {}, ...x } = e; if (!draft || e.gone) return e; const ties = {};
    for (const [p, to] of Object.entries(shape.kinds[e.kind].links ?? {})) if (isBuilt(to) && x.row[p] != null) { const key = own(had, p) && was && fold(String(was.row[p] ?? "")) === fold(String(x.row[p])) ? had[p] : named(to, x.row[p])?.key; if (key) ties[p] = key; }
    return Object.keys(ties).length ? { ...x, ties } : x;
  };
  const put = (e_) => { const n = namesOf(e_.kind), was = held.get(`${e_.kind}/${e_.key}`), e = tied(e_, was); if (!was) n.n += isExample(e) ? 0 : 1; else if (!was.gone) n.at.get(fold(was.name))?.delete(e.key); held.set(`${e.kind}/${e.key}`, e); if (!e.gone) goesBy(n.at, e); };
  const next = new Map(Object.entries(numbers)), numbersWere = new Map(next);
  const typed = new Map();   // the numbers that stood here first, looked at once: a sheet of thousands asks for one a line
  /** The next number: past every one ever given, and past any typed in before Hubricon gave them. */
  const numberFor = (k, p, { from, before = "" }) => { const at_ = `${k}/${p}`, taken = typed.get(at_) ?? typed.set(at_, new Set(standing(k).map((e) => fold(String(e.row[p] ?? ""))))).get(at_); let n = Math.max(from, next.get(at_) ?? 0); while (taken.has(fold(`${before}${n}`))) n += 1; next.set(at_, n + 1); return `${before}${n}`; };
  /** The owner's own numbers, before the things that have them are added: the counter goes past the highest, whatever becomes of them afterwards. */
  const highest = (f, values) => values.reduce((m, v) => { const s = String(v), b = f.before ?? "", d = fold(s).startsWith(fold(b)) ? s.slice(b.length) : s; return /^\d{1,12}$/.test(d) ? Math.max(m, Number(d)) : m; }, 0);
  const brought = (k, p, values) => { if (seat.role !== "owner") no("Only the owner can bring in numbers of their own.", "role"); const at_ = `${k}/${p}`, top = highest(shape.kinds[k].fields[p].numbered, values); if (top && top + 1 > (next.get(at_) ?? 0)) next.set(at_, top + 1); };
  /**
   * A shop has numbers of its own already: one typed with a new thing, or on one that has none, is kept as theirs, and the next one given comes after it.
   * Only figures typed get what stands before them. Nobody else has it, and it isn't one Hubricon gave to something since taken out (given).
   */
  const ownNumber = (k, p, v) => {
    const def = shape.kinds[k], { before = "" } = def.fields[p].numbered, t = valueIn(k, p, v), n = before && fold(t).startsWith(fold(before)) ? t.slice(before.length) : t, said = before && /^\d{1,12}$/.test(n) ? `${before}${n}` : t, one = def.name.toLowerCase(), at_ = `${k}/${p}`;
    if (standing(k).some((e) => fold(String(e.row[p] ?? "")) === fold(said))) no(`There is already a ${one} numbered ${said}.`, "name");
    if (given[at_]?.has(fold(said))) no(`${said} was given to a ${one} that has been taken out, and no number is given twice.`, "name");
    const top = highest(def.fields[p].numbered, [said]); if (top && top + 1 > (next.get(at_) ?? 0)) next.set(at_, top + 1); typed.get(at_)?.add(fold(said)); return said;
  };
  /** What the next one would be, after those and after n more are given: nothing is given by asking. */
  const nextAfter = (k, p, values, n = 0) => { const f = shape.kinds[k].fields[p].numbered, had = next.get(`${k}/${p}`), t = typed.get(`${k}/${p}`); if (seat.role === "owner") brought(k, p, values); let v; for (let i = 0; i <= n; i += 1) v = numberFor(k, p, f); if (had === undefined) next.delete(`${k}/${p}`); else next.set(`${k}/${p}`, had); if (!t) typed.delete(`${k}/${p}`); return v; };
  /** Signed, and so closed: null, or why this can't be changed. props: null for all of it. */
  const locked = (def, e, props) => {
    for (const s of Object.values(e.signed ?? {})) if (s.locks === true || (Array.isArray(s.locks) && (props === null || props.some((p) => s.locks.includes(p))))) return `${e.name} is signed (${s.by ?? "somebody"}, ${dayShort(s.at.slice(0, 10), day)}, ${timeWords(s.at)}), so ${props === null ? "it stays" : s.locks === true ? "nobody changes it" : `nobody changes its ${list(props.filter((p) => s.locks.includes(p)).map((p) => called(def, p)))}`}. Take the sign-off off first.`;
    return null;
  };

  /** Both sides of what is no longer as it stood: { is, was, change }, in the shape the history keeps. */
  const changed = (from, ids) => [...ids].flatMap((id) => { const e = held.get(id), was = from.get(id) ?? null; return e === was || (!was && e.gone) ? [] : [{ is: e, was, change: { kind: e.kind, key: e.key, ...(followed.has(id) ? { followed: true } : {}), before: was ? { name: was.name, row: was.row, by: was.by, day: was.day, made_at: was.made_at, ...carriesOf(was) } : null, after: e.gone ? null : { name: e.name, row: e.row, ...carriesOf(e) } } }]; });
  /** The rules every save is held to, of every piece that is there, this one's too (./rules.js). They look at what is entered itself, whatever this person is shown of it. */
  const holder = holderOf({ map, shape, manifests: [...others, manifest], clock }), side = { get: (id) => held.get(id), standing, named(e, p, to) { const x = e.ties?.[p] ? held.get(`${to}/${e.ties[p]}`) : null; return x ? (x.gone ? null : x) : named(to, e.row[p]); } };
  /** starts: where in touched each change began, so a sheet is told which of its lines it was. yes: the rules the person was asked about, outside the piece, and said yes to. */
  const hold = ({ before, touched, starts, yes }) => {
    const ids = touched.map((e) => `${e.kind}/${e.key}`), bad = holder.broken({ before: sideOf([...before.values()], map), after: side, touched: [...new Set(ids)], seat }); if (!bad.length) return;
    const opOf = (id) => { const j = ids.lastIndexOf(id); return starts.findLastIndex((x) => x <= j); }, on = (xs) => { const all = xs.filter((x) => starts.length > 1 || x.by !== `${x.e.kind}/${x.e.key}`).map((x) => x.e.name); return all.length ? ` That would be so of ${all.slice(0, 3).join(", ")}${all.length > 3 ? ` and ${all.length - 3} more` : ""}.` : ""; }, stop = (xs, words, code = "rule", more = {}) => no_(words, code, { ops: [...new Set(xs.map((x) => opOf(x.by)))], rule: code === "role" ? words : xs[0].rule.say, ...more });
    // each change with what it broke by itself: a sheet's lines are refused together, and never all for the reason of one. With a total it may be another line that goes
    const whys = (xs) => { const by = new Map(); for (const x of xs) { const i = opOf(x.by), total = x.rule.never.some(isTotal); if (!by.has(i) || (by.get(i).total && !total)) by.set(i, { say: x.rule.say, total }); } return by; };
    const hid = bad.filter((x) => x.blind); if (hid.length) stop(hid, "Whether that may be saved turns on something your role isn't shown, so somebody who sees it has to save it.", "role");
    const never = bad.filter((x) => !x.rule.ask); if (never.length) { const r = never[0].rule; stop(never, `${r.say}${on(never.filter((x) => x.rule === r))}`, "rule", { whys: whys(never) }); }
    const may = (r) => seat.role === "owner" || r.ask.includes(seat.role), cant = bad.filter((x) => !may(x.rule)); if (cant.length) { const r = cant[0].rule; stop(cant, `${r.say}${on(cant.filter((x) => x.rule === r))} Only ${["the owner", ...r.ask.map((x) => ROLES[x].name)].join(" or ")} can say yes to it.`, "rule", { whys: whys(cant) }); }
    const open = bad.filter((x) => !yes.includes(x.rule.say)); if (open.length) stop(open, `${open[0].rule.say}${on(open.filter((x) => x.rule === open[0].rule))} It asks first, and nobody has said yes.`, "ask", { whys: whys(open), asks: [...new Set(open.map((x) => x.rule.say))].map((say) => ({ say, on: on(open.filter((x) => x.rule.say === say)).trim() })) });
    for (const { rule, e } of bad) { const now = held.get(`${e.kind}/${e.key}`), y = { ...now, agreed: { ...now.agreed, [rule.say]: { by: me.name ?? null, at: stampAt(clock.now, zone) } } }; put(y); touched.push(y); }
  };
  /** The values of a change without the boxes of this one that this person sees nothing in and sends back as empty as they got them. */
  const unseenLeft = (k, op) => { const e = op.do === "edit" && typeof op.key === "string" ? held.get(`${k}/${op.key}`) : null, vs = op.values ?? {}; return !e || !isObject(vs) ? vs : Object.fromEntries(Object.entries(vs).filter(([p, v]) => !((v === null || v === "") && (op.was?.[p] ?? null) === null && e.row[p] != null && !hides(k, p) && hides(k, p, e)))); };
  /** What money stood here before this save, that this person can read (./hidden.js): worked out once, at the first save. */
  let stoodHid, books_; const hid_ = () => (stoodHid ??= hiddenOf({ entries: [...first.values()], shape, seat, books: booksOf() })), booksOf = () => (books_ ??= bookMoney({ map, seat, manifest, through: shape.booksIn(manifest) })), copied = new Map(), blind = shape.blindTo(seat), now_ = clock.now.toString(36);
  /** Everything that names this one or is named by it, or whose name stands in it, and holds money: what a save of this one may be made from. */
  const holdersNear = (hid, e, copied_) => {
    const def = shape.kinds[e.kind], out = new Set(), at = (id) => { if (hid.holders.has(id)) out.add(id); }; at(`${e.kind}/${e.key}`);
    for (const [p, v] of Object.entries(e.row)) if (typeof v === "string" && v) { const to = def.links?.[p]; if (e.ties?.[p]) at(`${to}/${e.ties[p]}`); for (const id of hid.called(v)) if (!to || id.startsWith(`${to}/`)) out.add(id); }
    // what its words name in the owner's books, and what is named by what it is linked to
    if (booksOf().from.length) for (const id of hid.booked([e, ...Object.entries(def.links ?? {}).map(([p, to]) => (e.row[p] != null && isBuilt(to) ? namedBy(e, p, to) : null))].flatMap((x) => (x ? Object.values(x.row).filter((v) => typeof v === "string" && v) : [])))) out.add(id);
    for (const id of [...hid.naming(e), ...hid.saying(copied_)]) out.add(id);
    return out;
  };
  /**
   * What a save leaves beside each value it wrote (docs/build/BUILDER.md, section 7): who wrote it, a person or its code, what money it repeats, and what
   * money its code had beside it. All of it whatever is hidden just now, as who may read the value is decided when it is read (./manifest.js noteOf, box).
   * What repeats money that is hidden now goes on the kind too, where the owner is told of it. ids: what it touched. typed(id): the values of it a person
   * gave, as Map { property => { v, how } } with how as assets/typed.js has it, or null: all of them. Only what they put in themselves is theirs: where the
   * box held something its code wrote, or something hidden, and any of that is left, the new value goes by the old one's notes, whatever the page says of
   * it. That is told from the value held here. ours: what its Claude made up as an example, which no person gave. hides: what a sheet being kept hides beside the marks
   * (./hidden.js add).
   */
  function veil(before, ids, { typed = () => null, ours = false, hides = null, names = false } = {}) {
    const all = [...ids].map((id) => held.get(id)).filter((e) => e && !e.gone && isBuilt(e.kind)), idOf = (e) => `${e.kind}/${e.key}`, was = (e) => before.get(idOf(e)), ps = (e) => Object.keys(shape.kinds[e.kind].fields).filter((p) => e.row[p] != null && ((x) => !x || x.gone || (x.row[p] ?? null) !== e.row[p])(was(e))), hid = hid_();
    const freshOf = new Map(all.map((e) => [idOf(e), new Set(ps(e))])), sayOf = (e, p) => (freshOf.get(idOf(e))?.has(p) ? hides?.(e, p) ?? null : null); for (const e of all) hid.add(e, { mine: freshOf.get(idOf(e)), hides: sayOf });
    const near = new Map(), all_ = new Set(), stood = (e, p) => { const w = was(e); return w && !w.gone && w.row[p] != null ? w : null; };
    /** Who gave this value: "theirs", "over", a person's words over what stood there, or "code". */
    const whose = (e, p) => {
      const t = typed(idOf(e)); if (t === null) return "theirs"; const x = t.get(p); if (!x || x.v !== e.row[p] || x.how === "mixed") return "code"; if (x.how === "pick") return tellsFigure(x.v) ? "code" : "theirs";
      const w = stood(e, p); return !w || (x.how === "own" && !leftIn(w.row[p], x.v)) ? "theirs" : "over";
    }, unsaid = (e, p) => { const by = whose(e, p); return by === "code" || (by === "over" && !notedOf(stood(e, p), p)?.t); };
    // one figure typed once may have been said to be typed in the wrong place: beside money the code wrote, the same number is the code's too
    const moneys = new Set(all.flatMap((e) => [...freshOf.get(idOf(e))].filter((p) => typeof e.row[p] === "number" && isMoney(shape.kinds[e.kind].fields[p]) && unsaid(e, p)).map((p) => e.row[p]))), code = (e, p) => unsaid(e, p) || (typeof e.row[p] === "number" && moneys.has(e.row[p]) && typed(idOf(e)) !== null);
    for (const e of all) { const own_ = holdersNear(hid, e, typed(idOf(e)) === null ? [] : [...freshOf.get(idOf(e))].filter((p) => code(e, p) && typeof e.row[p] === "string" && shape.kinds[e.kind].fields[p].type === "text" && !shape.kinds[e.kind].fields[p].choices).map((p) => fold(e.row[p]))); for (const id of own_) all_.add(id); near.set(e, own_); }
    /**
     * What whoever may not see money reads already, said again, tells them nothing new. Words: the whole of a box, to the letter, of what this was made from,
     * of what it names, or typed in this save. A number: of what holds the money itself, or typed, and no figure of money beside it. Only where each
     * piece that shows what is written shows where it stood too: a piece of its own may show them one and not the other. Each box that said it is named,
     * with how it came to say it, as it counts only while they may read it there.
     */
    const shows = (m, k, p) => m.adds.some((x) => x.id === k) || (m.reads?.[k] ?? []).includes(p), readers = [...others, manifest];
    let seen = null; const see = () => {
      const from = new Map([...all_].map((id) => [id, hid.holders.get(id).e])), out = []; for (const e of all) from.set(idOf(e), e);
      const priced = new Set(from.keys()); for (const e of all) for (const [p, to] of Object.entries(shape.kinds[e.kind].links ?? {})) if (isBuilt(to) && e.row[p] != null) { const x = namedBy(e, p, to); if (x && !from.has(`${to}/${x.key}`)) from.set(`${to}/${x.key}`, x); }
      for (const [id, e] of from) for (const [p, v] of Object.entries(e.row)) {
        if (e.book) { out.push({ v, k: e.kind, p, said: [sourceSaid({ k: e.kind, p, typed: "t" })] }); continue; }   // theirs to read in the books, where the piece shows it
        const f = shape.kinds[e.kind].fields[p]; if (!f || !["number", "string"].includes(typeof v) || (typeof v === "number" && !priced.has(id)) || isMoney(f) || sayOf(e, p) || (freshOf.get(id)?.has(p) && code(e, p))) continue;
        const note = notedOf(e, p), tag = tagOf(e, p), c = [...(note?.c ?? []), ...(tag ? [`${e.kind}.${p}@${tag}`] : [])], plain = !byCode(shape.kinds[e.kind], p, f);
        out.push({ v, k: e.kind, p, said: [sourceSaid({ k: e.kind, p, typed: plain || note?.t || freshOf.get(id)?.has(p) ? "t" : note?.b.length ? `b${[...note.b].sort().at(-1)}` : "", c, n: note?.n ?? [] }), ...(note?.s ?? [])] });
      }
      return out;
    }, said = (v, k, p) => (typeof v === "number" && hid.counts(all_, v) ? [] : [...new Set((seen ??= see()).filter((x) => x.v === v && readers.every((m) => !shows(m, k, p) || shows(m, x.k, x.p))).flatMap((x) => x.said))].slice(0, SOURCES));
    for (const e of all) {
      const def = shape.kinds[e.kind], fresh = [...freshOf.get(idOf(e))], by = names ? all_ : near.get(e), ms = [], twin = was(e) && !was(e).gone ? {} : hid.twin(e.kind, e.row, e.key);
      if (names && fresh.includes(def.keyProp) && !def.fields[def.keyProp].numbered && !hid.says(all_, e.name) && hid.named(e.name, code(e, def.keyProp) ? by : undefined, new Set([...near.get(e), ...hid.within(e.name)])).some(hid.hid)) no(`There is a figure in "${e.name}" that is hidden from people who may not see costs and prices, and everybody here reads what ${/^[aeiou]/i.test(def.name) ? "an" : "a"} ${def.name.toLowerCase()} goes by. Leave it out of the name.`, "value");
      for (const p of fresh) {
        const f = def.fields[p], v = e.row[p], to = own(def.links, p) ? def.links[p] : null; if (p === def.keyProp || f.numbered || f.choices || !["number", "text"].includes(f.type) || (to && (e.ties?.[p] || named(to, v))) || isMoney(f)) continue;
        const by_ = whose(e, p), old = by_ === "over" ? notedOf(stood(e, p), p) : null, theirs = !code(e, p) && !ours, note = (what) => ms.push(...noteIn([...(e.books ?? []), ...ms], p, v, what)); if (theirs) note("t"); else if (blind) note(`b${now_}`); else for (const at of old?.b ?? []) note(`b${at}`);
        if (sayOf(e, p) !== null) continue;   // the owner has said of these very figures
        // written over, it is a repeat of the same money still, and one that is hidden stays so whoever writes over it, till nothing of it is left
        for (const { of, at } of old?.copies ?? []) note(`c${fromSaid(of)}:${at}`); if (typed(idOf(e)) === null || by_ !== "theirs") for (const m of stillCopy(e, p, stood(e, p))) ms.push(...noteIn([...(e.books ?? []), ...ms], p, v, m));
        // said again whole, what a thing of the books goes by tells nothing
        const c = hid.says(all_, v) ? [] : [...(twin[p] ?? []), ...hid.holds(v, { self: `${idOf(e)}/${p}`, near: by, told: code(e, p) ? (names ? all_ : near.get(e)) : undefined })];
        if (c.length) { note(`c${fromSaid(c)}:${now_}`); if (c.some(hid.hid)) { const tag = hiddenTag(f) ?? `${now_}${COPIED}`; copied.set(`${e.kind}\n${p}\n${tag}`, [e.kind, `cashc:${p}:${tag}`]); if (draft) ms.push(`words:cashc:${p}:${tag}`); } }
        if (by_ === "over") { if (old?.n.length) note(`n${fromSaid(old.n)}`); for (const x of old?.s ?? []) note(`s${x}`); continue; }
        if (!code(e, p)) continue;
        const froms = [...hid.from(all_), ...(byCode(def, p, f) ? booksOf().from : [])];   // a cost it read could be in any of it: a link is asked about nowhere, so there only beside one
        if (froms.length) note(`n${fromSaid(froms)}`); if (!c.length) for (const x of said(v, e.kind, p)) note(`s${x}`);
      }
      if (ms.length) { const x = marked(e, ms); held.set(idOf(e), x); hid.add(x, { mine: freshOf.get(idOf(e)), hides: sayOf }); }
    }
  }
  /** A copy that is hidden now and is written over stays hidden, as money itself does (./manifest.js stillMoney). What it says: of a sheet here, and of any other save in veil. */
  const copyIn = (e, p) => { const c = notedOf(e, p)?.c ?? []; return c.length && shape.box(e.kind, p, e) === true ? `c${fromSaid(c)}:${now_}` : null; }, stillCopy = (e, p, was) => { const x = was ? copyIn(was, p) : null; return x ? [x] : []; };
  const stillSheet = (e, row) => Object.entries(row).flatMap(([p, v]) => { if (v == null || v === e.row[p] || !/\d/.test(String(v))) return []; const x = copyIn(e, p); return x ? [noteOf(p, v, x)] : []; });
  const steps = [];   // each save by itself, newest first
  /** In a draft, how each value that changed came to stand there, beside what it was: what the owner reads at Turn it on (./came.js). */
  const tieIn = (e, p) => e.ties?.[p] ?? (own(shape.kinds[e.kind].links, p) && e.row[p] != null ? others_(shape.kinds[e.kind].links[p], e.row[p])[0]?.key : null) ?? null;
  const layered = (e, was, ps, wayIn) => { if (!draft) return e; let of = e.came?.of; for (const p of ps) if ((e.row[p] ?? null) !== (was.row[p] ?? null)) of = !wayIn ? Object.fromEntries(Object.entries(of ?? {}).filter(([q]) => q !== p)) : laid(of, p, { w: wayIn(p), value: e.row[p], had: was.row[p] ?? null, tie: tieIn(was, p) }); const { of: _, ...came } = e.came ?? {}, now = { ...came, ...(of && Object.keys(of).length ? { of } : {}) }, { came: _c, ...bare } = e; return Object.keys(now).length ? { ...bare, came: now } : bare; };
  /** Of a new one, what of it the piece wrote beside what was typed. What Hubricon gave it, a number or a name, is nobody's doing. */
  const written = (row, ps, wayIn) => { const of = Object.fromEntries(ps.filter((p) => row[p] != null && ["p", "c"].includes(wayIn(p))).map((p) => [p, [[wayIn(p), row[p]]]])); return Object.keys(of).length ? { of } : {}; };
  /** typed: in a draft, for each change, which of its values a person typed into a box. pressed: it came close after a press of theirs (assets/typed.js). What is neither is the code's own. */
  function save(ops, { brought: theirs = false, sheet = false, way = sheet ? "sheet" : "hand", from: sheetName = null, typed: filled = null, pressed = false, hands = null, how = null, yes = [] } = {}) {
    fromSheet = sheet; const example = way === "claude", came = way === "sheet" ? { came: { way, name: sheetName ?? "a spreadsheet" } } : example ? { came: { ...AN_EXAMPLE } } : {}, byHands = (i, ps) => !filled || (Array.isArray(filled[i]) && filled[i].some((p) => ps.includes(p))), code = Boolean(filled) && !pressed, wayIn = (i) => (p) => (way === "sheet" ? "s" : !filled || (Array.isArray(filled[i]) && filled[i].includes(p)) ? "t" : pressed ? "p" : "c");
    if (!Array.isArray(ops) || !ops.length) no("hub.save takes a list: [{ do, kind, key, values }].");
    if (ops.length > MOST.ops) no(`One save holds at most ${MOST.ops} changes.`);
    let claims = new Map(); const before = new Map(held), wasMade = made, wasNext = new Map(next), touched = [], starts = [], out = [];
    /** An example gives its name up to anything of theirs. */
    const aside = (k, name, key, theirs_ = true) => { if (!example && theirs_) for (const e of others_(k, name, key)) if (isExample(e)) { const g = { ...e, gone: true }; put(g); touched.push(g); } };
    /** What somebody else changed since it was read. What this same save did to it a step ago is nobody else's: an edit and a sign-off go in one. */
    const movedOn = (was, e, ps) => { const stood = before.get(`${e.kind}/${e.key}`); return ps.find((p) => { const x = was[p] ?? null; return x !== (e.row[p] ?? null) && !(stood && stood !== e && x === (stood.row[p] ?? null)); }); };
    try {
      for (const [i, op] of ops.entries()) {
        starts.push(touched.length); if (!isObject(op)) no(`Change ${i + 1} is { do, kind, key, values }.`);
        const odd = Object.keys(op).find((x) => !OP.includes(x) && !(sheet && x === "wrote"));
        if (odd) no(`Change ${i + 1}: "${odd}" isn't part of a change. The parts are do, kind, key, values.`);
        if (!["add", "edit", "remove", "sign", "unsign"].includes(op.do)) no(`Change ${i + 1}: do is add, edit, remove, sign or unsign.`);
        const k = op.kind;
        if (typeof k !== "string" || !own(shape.kinds, k)) no(`Change ${i + 1}: there is no kind ${String(k).slice(0, 40)}.`);
        if (!isBuilt(k)) no(`${shape.kinds[k].plural} come from the owner's files, and nothing here changes those.`, "role");
        const def = shape.kinds[k], values = unseenLeft(k, op), props = isObject(values) ? Object.keys(values) : no(`Change ${i + 1}: values is { property: value }.`);
        if (op.do === "sign" || op.do === "unsign") {
          const s = op.sign, e = typeof op.key === "string" ? held.get(`${k}/${op.key}`) : null;
          if (!own(def.signs, s)) no(`${def.name} has no sign-off called ${String(s).slice(0, 40)}. It has ${list(Object.keys(def.signs ?? {})) || "none"}.`);
          if (props.length) no(`Change ${i + 1}: a sign-off holds no values. Save those first.`);
          if (!e || e.gone) no(`That ${def.name.toLowerCase()} isn't here any more. Read them again.`, "changed");
          const is = e.signed?.[s] ?? null, why = maySign(manifest, seat, me, def, k, s, op.do === "unsign" ? is : null, shape.kinds); if (why) no(why, "role");
          if (op.do === "sign") {
            if (is) no(`${is.by ?? "Somebody"} signed ${e.name} already, ${dayShort(is.at.slice(0, 10), day)}, ${timeWords(is.at)}.`, "changed");
            // what is signed is what they had in front of them
            const seen = isObject(op.was) ? Object.keys(op.was).filter((p) => own(def.fields, p) && !hides(k, p, e)) : [];
            if (!seen.length) no(`Read this ${def.name.toLowerCase()} before signing it.`, "changed");
            const moved = movedOn(op.was, e, seen); if (moved) no(`Somebody changed ${theOne(def, moved)} of ${e.name} since you opened this. Look at it again before you sign.`, "changed");
          } else if (!is) no(`${e.name} isn't signed.`, "changed");
          const signed = { ...e.signed }; if (op.do === "sign") signed[s] = { by: me.name ?? null, id: me.id ?? null, at: stampAt(clock.now, zone), locks: def.signs[s].locks }; else delete signed[s];
          const { signed: _had, ...bare } = e, now = marked(Object.keys(signed).length ? { ...bare, signed } : bare, words); put(now); touched.push(now); out.push(now); continue;
        }
        if (op.sign !== undefined) no(`Change ${i + 1}: sign goes with do: "sign" or "unsign".`);
        const byHand = props.find((p) => own(signFields(def), p)); if (byHand) no(`${byHand} isn't typed in: Hubricon says who signed, and when. Use { do: "sign", kind: "${k}", key, sign: "${byHand.replace(/_(by|at)$/, "")}" }.`);
        const bad = props.find((p) => !own(def.fields, p));
        if (bad) no(`${def.name} has no ${bad}. It has ${list(Object.keys(def.fields))}.`);
        const refused = mayDo(manifest, seat, op.do, k, props, shape.kinds) ?? (props.some((p) => hides(k, p)) ? "Your role doesn't see that value, so it can't change it." : null);
        if (refused) no(refused, "role");
        const outside = own(reads, k) ? props.find((p) => !reads[k].includes(p)) : null;
        if (outside) no(`This piece doesn't read ${outside} of ${inWords(k)}, so it can't change it. Put it in reads.`, "undeclared");
        if (op.do === "add") {
          if (op.key !== undefined) no(`Change ${i + 1}: a new ${def.name.toLowerCase()} gets its key from Hubricon.`);
          const row = {}, kept = [], byHand_ = byHands(i, props);
          for (const [p, f] of Object.entries(def.fields)) {
            // an example never takes a number of the business's own, nor one it was given
            if (example && f.numbered) {
              // one its Claude has a name for keeps it, unless that could be a number of theirs. Nor does it take a name that something here still says
              const sent = own(values, p) ? valueIn(k, p, values[p]) : null, theirs_ = (x) => /^\d+$/.test(x) || (f.numbered.before && fold(x).startsWith(fold(f.numbered.before)) && /^\s*\d/.test(x.slice(f.numbered.before.length))), used = new Set(standing(k).map((e) => fold(String(e.row[p] ?? "")))); if (sent !== null && sent !== "next" && !theirs_(sent) && !used.has(fold(sent))) { row[p] = sent; continue; }
              for (const [k2, d] of Object.entries(shape.kinds)) if (d.built) for (const [l, to] of Object.entries(d.links ?? {})) if (to === k) for (const x of standing(k2)) used.add(fold(String(x.row[l] ?? "")));
              let i = 1; while (used.has(fold(`Example ${i}`))) i += 1; row[p] = `Example ${i}`; continue;
            }
            const own_ = f.numbered && own(values, p) && ![null, "", "next"].includes(values[p]);
            if (own_ && theirs && seat.role === "owner") { row[p] = valueIn(k, p, values[p]); const f_ = fold(String(row[p])); if (standing(k).some((e) => fold(String(e.row[p] ?? "")) === f_)) no(`There is already a ${def.name.toLowerCase()} numbered ${row[p]}.`, "name"); kept.push(p); continue; }
            if (own_) { row[p] = ownNumber(k, p, values[p]); kept.push(p); continue; }
            row[p] = f.numbered ? numberFor(k, p, f.numbered) : own(values, p) ? valueIn(k, p, values[p]) : null;
          }
          let name = row[def.keyProp];
          if (name == null) { const as = example ? `Example ${def.name.toLowerCase()}` : def.name; let n = example ? 1 : namesOf(k).n + 1; while (!free(k, `${as} ${n}`)) n += 1; name = row[def.keyProp] = `${as} ${n}`; }
          aside(k, name, undefined, byHand_ || !code); if (!free(k, name)) no(`There is already a ${def.name.toLowerCase()} called ${name}.`, "name");
          const itself = Object.entries(def.links ?? {}).find(([p, to]) => to === k && row[p] != null && fold(row[p]) === fold(name)); if (itself) no(`${name} can't have itself as ${theOne(def, itself[0])}.`, "value");
          made += 1;
          const of = !filled || way !== "hand" ? {} : written(row, props.filter((p) => !def.fields[p].numbered || kept.includes(p)), wayIn(i)), made_ = came.came ?? (!byHand_ ? { way: code ? "code" : "press", ...of } : of.of ? of : null);
          const e = marked({ kind: k, key: newKey(made), name, row, ...(kept.length ? { brought: kept } : {}), ...(sheet && op.wrote ? { wrote: { ...op.wrote } } : {}), ...(made_ ? { came: made_ } : {}), by: example || (!byHand_ && code) ? CLAUDE : me.name ?? null, day, made_at: at, gone: false });
          put(e); touched.push(e); out.push(e);
          continue;
        }
        const e = typeof op.key === "string" ? held.get(`${k}/${op.key}`) : null;
        if (!e || e.gone) no(`That ${def.name.toLowerCase()} isn't here any more. Read them again.`, "changed");
        if (props.some((p) => hides(k, p, e))) no("Your role doesn't see that value, so it can't change it.", "role");
        const touch = op.do === "remove" ? null : props.filter((p) => { try { return valueIn(k, p, values[p]) !== (e.row[p] ?? null); } catch { return true; } }).concat(sheet && op.wrote ? Object.keys(op.wrote).filter((p) => !props.includes(p)) : []), stood = before.get(`${k}/${op.key}`);
        // signed as it stands, or as it stood when this save began: a sign-off is taken off in a save of its own, so the history shows it
        const shut = locked(def, e, touch) ?? (stood && !stood.gone ? locked(def, stood, touch) : null); if (shut) no(shut, "locked");
        if (op.do === "remove") { const g = marked({ ...e, ...(filled ? { came: { ...e.came, out: code ? "c" : "p" } } : {}), gone: true }, words); put(g); touched.push(g); continue; }
        if (!props.length && !(sheet && op.wrote)) no(`Change ${i + 1}: say what changes, in values.`);
        const was = isObject(op.was) ? op.was : {}, unsaid = props.find((p) => !own(was, p));
        if (unsaid) no(`Read this ${def.name.toLowerCase()} before changing ${theOne(def, unsaid)}: a change says what it was.`, "changed");
        const moved = movedOn(was, e, props);
        if (moved) no(`Somebody changed ${theOne(def, moved)} of ${e.name} since you opened this. Look at it again first.`, "changed");
        const row = { ...e.row }, typed_ = [];
        for (const p of props) {
          const f = def.fields[p], had = e.row[p] ?? null; if (!f.numbered) { row[p] = valueIn(k, p, values[p]); continue; }
          if (had === null && values[p] === "next") row[p] = numberFor(k, p, f.numbered);
          else if (had === null && ![null, undefined, ""].includes(values[p])) { row[p] = ownNumber(k, p, values[p]); typed_.push(p); }
          else if ((values[p] || null) !== had) no(`The ${numberName(def, p)} of ${e.name} never changes once it has one.`, "value");
        }
        if (row[def.keyProp] == null) no(`${def.name}: this needs ${theOne(def, def.keyProp)}.`, "value");
        const name = row[def.keyProp], byHand_ = byHands(i, touch);
        if (name !== e.name) aside(k, name, e.key, byHand_ || !code); if (!free(k, name, e.key)) no(`There is already a ${def.name.toLowerCase()} called ${name}.`, "name");
        const itself = Object.entries(def.links ?? {}).find(([p, to]) => to === k && own(values, p) && row[p] != null && fold(row[p]) === fold(name)); if (itself) no(`${name} can't have itself as ${theOne(def, itself[0])}.`, "value");
        // words that couldn't be read stand until the box beside them is given something
        const { wrote: had_, ...bare_ } = e, wrote = { ...Object.fromEntries(Object.entries(had_ ?? {}).filter(([p]) => (row[p] ?? null) === (e.row[p] ?? null))), ...(sheet ? op.wrote : null) };
        // what somebody changed by hand is theirs, whoever put it there. Bringing a sheet in over what the business entered, in a draft, is the sheet's doing
        const from_ = !touch.length || example ? bare_ : !byHand_ ? bare_ : way === "sheet" ? { ...bare_, ...(draft && !Object.hasOwn(e, "base") ? { came: { ...came.came, ...(e.came?.of ? { of: e.came.of } : {}) } } : {}) } : { ...asTheirs(bare_), ...(isExample(e) ? { by: me.name ?? null, day } : {}) };
        const now = marked({ ...layered({ ...from_, name, row }, e, props.filter((p) => !(def.fields[p].numbered && values[p] === "next")), example ? null : wayIn(i)), ...(typed_.length ? { brought: [...new Set([...(e.brought ?? []), ...typed_])] } : {}), ...(Object.keys(wrote).length ? { wrote } : {}) }, [...books, ...stillMoney(e, row, { sheet }), ...(sheet ? stillSheet(e, row) : [])]);
        put(now); touched.push(now); out.push(now);
        // what names it follows it
        if (name !== e.name) for (const [k2, d] of Object.entries(shape.kinds)) if (d.built) for (const [p, to] of Object.entries(d.links ?? {})) if (to === k) for (const x of standing(k2)) if (x.row[p] != null && fold(x.row[p]) === fold(e.name) && (x.ties?.[p] ?? e.key) === e.key) { if (closed(x, p) || closed(before.get(`${k2}/${x.key}`), p)) no(`${d.name} ${x.name} is signed and names ${e.name}, so that name stays.`, "locked"); const of = x.came?.of?.[p], y = marked({ ...x, row: { ...x.row, [p]: name }, ...(p === d.keyProp ? { name } : {}), ...(of ? { came: { ...x.came, of: { ...x.came.of, [p]: [...of.slice(0, -1), [of.at(-1)[0], name, ...of.at(-1).slice(2)]] } } } : {}) }, words); put(y); touched.push(y); followed.add(`${y.kind}/${y.key}`); }
      }
      if (holder) hold({ before, touched, starts, yes });
      if (way !== "sheet") {
        // each says so of the value it gave: one that a later change in the same save wrote over is that one's
        const by = new Map(), told = (i) => [...(Array.isArray(hands[i]) ? hands[i].map((p) => [p, own(how?.[i], p) ? String(how[i][p]) : "over"]) : []), ...(isObject(how?.[i]) ? Object.entries(how[i]).filter(([, x]) => x === "mixed") : [])];
        if (hands) for (const [i, from] of starts.entries()) for (const e of touched.slice(from, starts[i + 1] ?? touched.length)) { const id = `${e.kind}/${e.key}`, t = by.get(id) ?? by.set(id, new Map()).get(id); for (const [p, x] of told(i)) t.set(p, { v: e.row[p], how: x }); }
        veil(before, new Set(touched.map((e) => `${e.kind}/${e.key}`)), { names: way === "hand", ours: example, typed: (id) => (hands && !example ? by.get(id) ?? new Map() : null) }); claims = by;
      }
    } catch (err) { held.clear(); names.clear(); for (const [a, b] of before) held.set(a, b); made = wasMade; next.clear(); for (const [a, b] of wasNext) next.set(a, b); throw err; }
    const keys = new Set(touched.map((e) => `${e.kind}/${e.key}`)); steps.unshift(changed(before, keys).map((x) => x.change));
    return { claims, rows: out.filter((e, i) => out.findIndex((x) => x.key === e.key && x.kind === e.kind) === i).map((e) => held.get(`${e.kind}/${e.key}`)).filter((e) => !e.gone).map((e) => ({ kind: e.kind, ...(own(reads, e.kind) ? rowOf(e.kind, e, fieldsOf(e.kind)) : { key: e.key, title: e.name }) })), n: keys.size };
  }

  /**
   * Of what a person put into boxes in that save, what these people can't read, and why: [{ named, who: [seat], why }]. They are told, as nothing else
   * says it: "software", its code wrote some of what stands there; "stood", there was hidden money there; "repeats", it says some again.
   */
  function unseen({ claims }, seats) {
    return [...claims].flatMap(([id, t]) => { const e = held.get(id); if (!e || e.gone) return []; return [...t].flatMap(([p, x]) => {
      const f = shape.kinds[e.kind].fields[p]; if (!f || isMoney(f) || e.row[p] == null || x.v !== e.row[p]) return []; const from = seats.filter((s) => !hides(e.kind) && !shape.hides(s, e.kind, p) && shape.hides(s, e.kind, p, e)); if (!from.length) return [];
      const note = notedOf(e, p); return [{ named: theOne(shape.kinds[e.kind], p), who: from, why: !note?.t ? "software" : note.c.length ? "repeats" : "stood" }];
    }); });
  }

  // ── who changed what ──
  /** saves: from the store, newest first, each with the changes asked about. Cut to what this person and this piece may read, as a row is. */
  function history(saves, k) {
    const fields = fieldsOf(k), def = shape.kinds[k]; if (!isBuilt(k)) no(`Who changed what is kept for what software keeps, not for ${inWords(k)}: that came from the owner's files.`);
    return saves.flatMap((s) => s.changes.filter((c) => c.kind === k).map((c) => {
      const marks = { books: [...new Set([...(c.before?.books ?? []), ...(c.after?.books ?? []), ...(held.get(`${k}/${c.key}`)?.books ?? [])])] }, a = c.before?.row ?? {}, b = c.after?.row ?? {};
      const what = !c.before || !c.after ? [] : Object.keys(def.fields).filter((p) => own(fields, p) && ![a, b].some((row) => hides(k, p, { ...marks, row })) && (a[p] ?? null) !== (b[p] ?? null)).map((p) => ({ property: p, name: called(def, p), type: isMoney(def.fields[p]) && inDollars(def.fields[p]) ? "money" : def.fields[p].type, was: a[p] ?? null, now: b[p] ?? null }));
      const on = Object.keys(c.after?.signed ?? {}).find((x) => !c.before?.signed?.[x]), off = Object.keys(c.before?.signed ?? {}).find((x) => c.after && !c.after.signed?.[x]);
      return { key: c.key, title: (c.after ?? c.before).name, at: stampAt(Date.parse(s.at), zone), by: s.by ?? null, did: !c.before ? "added" : !c.after ? "removed" : on ? "signed" : off ? "unsigned" : "changed", ...(on || off ? { sign: on ?? off } : {}), ...(s.what === "undo" ? { undo: true } : {}), ...(!c.before && c.after.came?.way === "sheet" ? { from: c.after.came.name } : {}), ...((yes) => (yes.length ? { agreed: yes } : {}))(Object.keys(c.after?.agreed ?? {}).filter((say) => c.after.agreed[say]?.at !== c.before?.agreed?.[say]?.at)), what };
    }));
  }

  return {
    read, save, unseen, onToday, match, shape, history, brought, next: nextAfter,
    readAll(asks) { if (!Array.isArray(asks) || !asks.length) no("hub.read takes a read, or a list of them."); if (asks.length > MOST.asks) no(`One trip holds at most ${MOST.asks} reads.`); return asks.map(read); },
    replay(saves) { if (!Array.isArray(saves) || saves.length > 200) no("That is more than one trial holds. Open the draft again to start over."); for (const ops of saves) save(ops); },
    steps,
    /** What a sheet brought, once all of its lines are in: marks(entry) goes on each, and what repeats a figure that is hidden, one of its own too, is hidden with it. hides: as veil has it. */
    settle({ marks, hides }) { const ids = [...held.keys()].filter((id) => held.get(id) !== first.get(id)); for (const id of ids) { const e = held.get(id), ms = e.gone ? [] : marks(e); if (ms.length) held.set(id, marked(e, ms)); } veil(first, ids, { hides }); },
    /** For the store: what each thing touched was expected to be, what it is now, and both sides for the history. */
    get change() {
      const all = changed(first, held.keys());
      return { expect: all.map(({ is, was }) => ({ kind: is.kind, key: is.key, rev: was?.rev ?? null })), puts: all.map((x) => x.is), kinds: kindsOf([...copied.values()]), changes: all.map((x) => x.change), numbers: [...next].filter(([a, n]) => numbersWere.get(a) !== n).map(([at_, n]) => ({ at: at_, was: numbersWere.get(at_) ?? null, next: n })) };
    },
  };
}
const kindsOf = (xs) => { const out = {}; for (const [k, m] of xs) (out[k] ??= []).push(m); return out; };
/** What goes with an entry besides its values: whether money on it came from the books, who signed it, which of its numbers were the owner's own, words of a sheet that couldn't be read, and the way it came in. */
export const carriesOf = (e) => ({ ...(e.books ? { books: e.books } : {}), ...(e.signed ? { signed: e.signed } : {}), ...(e.brought ? { brought: e.brought } : {}), ...(e.wrote ? { wrote: e.wrote } : {}), ...(e.came ? { came: e.came } : {}), ...(e.ties ? { ties: e.ties } : {}), ...(e.agreed ? { agreed: e.agreed } : {}) });
/** Every kind that pieces brought: what this one keeps and reads, and what names either. */
export const builtIn = (manifest, others) => [...new Set([...others, manifest].flatMap((m) => m.adds.map((k) => k.id)))];
