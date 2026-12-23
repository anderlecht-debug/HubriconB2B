/**
 * What a piece's code may read and save (docs/build/BUILDER.md, section 3). Everything here is decided from the manifest the server stored, the
 * person's own seat and the map as that person may see it; nothing the code says about itself is used.
 *
 *   worldOf({ map, seat, manifest, others, entries, me, day, at, zone, newKey })
 *       .read(ask), .readAll([ask, ...])    { rows, total, page, pages, from } ; refusals throw Refused
 *       .today(days)                        what its lines for Today would say in the next days: [{ day, says }], each at the first day it holds
 *       .save([op, ...])                    works it out on a copy; { rows, changes, said }: nothing is kept here
 *       .replay([[op, ...], ...])           what was tried on a draft, put back on the copy in the same order
 *       .change                             { expect, puts, changes } for the store's commit, of what was saved so far
 *
 * map: already as this person may see it (lib/access.js veil). Conditions, sorting and sums run on what is left after that and after the
 * manifest's own cut, so neither a refusal, a sort nor a count gives away a value the person or the piece may not see.
 */
import { fold } from "../ontology.js";
import { sourcesOf } from "./sources.js";
import { hoursBetween, isTime, msOf, timeOf, timeWords } from "./time.js";
import { conditionSay, inWords, isMoney, isTotal, mayDo, moneyIn, readsOf, shapeOf } from "./manifest.js";

export class Refused extends Error { constructor(say, code = "refused") { super(say); this.name = "Refused"; this.say = say; this.code = code; } }
export const MOST = { asks: 12, rows: 2000, ops: 50, chars: 100_000, linked: 50, text: 4000 };
const ASK = ["kind", "fields", "where", "sort", "group", "linked", "limit", "page"], OP = ["do", "kind", "key", "values", "was"], GROUP = ["by", "count", "sum", "avg", "min", "max", "hours"];
const own = (o, k) => typeof k === "string" && Object.hasOwn(o ?? {}, k), isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const no = (say, code) => { throw new Refused(say, code); };
const list = (xs) => xs.join(", ");
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const isDay = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && addDays(s, 0) === s;
/** "today", "+3", "-30" or a day written out. */
const dayOf = (v, today) => (v === "today" ? today : typeof v === "string" && /^[+-]\d{1,4}$/.test(v) ? addDays(today, Number(v)) : isDay(v) ? v : null);
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Fri Jun 5", with the year when it isn't this one: the same way kit.day says it. */
const dayShort = (iso, now) => { const d = new Date(`${iso}T00:00:00Z`); return `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}${iso.slice(0, 4) === now.slice(0, 4) ? "" : `, ${iso.slice(0, 4)}`}`; };
const weekOf = (iso) => addDays(iso, -((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7));
const STAMPS = { by: { type: "text", means: "who entered it" }, day: { type: "date", means: "the day it was entered" } };

export function worldOf({ map, seat, manifest, others = [], entries = [], me = {}, day, at = null, zone = "America/Chicago", newKey = (n) => `try${n}` }) {
  const shape = shapeOf(map, [...others, manifest]), reads = readsOf(manifest), hides = (k, p = null, entry = null) => shape.hides(seat, k, p, entry);
  // saved while its piece could see a cost or a price: said on the entry, so no later version shows it to somebody who may not
  const books = moneyIn(manifest, map, others).needs, marked = (e) => (books.length ? { ...e, books: [...new Set([...(e.books ?? []), ...books])] } : e);
  const isBuilt = (k) => shape.kinds[k]?.built === true;
  const held = new Map(), first = new Map();   // `kind/key` -> the entry as it stands on this copy, and as it stood before any save here
  for (const e of entries) { held.set(`${e.kind}/${e.key}`, e); first.set(`${e.kind}/${e.key}`, e); }
  let made = 0;
  const followed = new Set();   // changed only because what they name was renamed
  const standing = (k) => [...held.values()].filter((e) => e.kind === k && !e.gone);
  // a kind's names, folded, each with its keys, and how many were ever entered: a sheet of thousands asks of every line (lib/built/sheet.js)
  const names = new Map(), namesOf = (k) => { if (!names.has(k)) { const at = new Map(), all = [...held.values()].filter((e) => e.kind === k); names.set(k, { at, n: all.length }); for (const e of all) if (!e.gone) goesBy(at, e); } return names.get(k); };
  const goesBy = (at_, e) => { const f = fold(e.name); (at_.get(f) ?? at_.set(f, new Set()).get(f)).add(e.key); };

  /** What of a kind this piece reads: its declared properties, with what each is. */
  const fieldsOf = (k) => { if (!own(reads, k)) no(`This piece doesn't read ${inWords(k)}. Put it in reads, in manifest.json. It reads ${list(Object.keys(reads)) || "nothing yet"}.`, "undeclared"); const all = shape.propertiesOf(k); return { ...Object.fromEntries(reads[k].filter((p) => own(all, p)).map((p) => [p, all[p]])), ...(isBuilt(k) ? STAMPS : {}) }; };
  const rowOf = (k, x, fields) => {
    if (!isBuilt(k)) { const r = { key: x._key, title: x._title }; for (const p of Object.keys(fields)) r[p] = x[p] ?? null; return r; }
    const r = { key: x.key, title: hides(k) ? null : x.name };
    for (const p of Object.keys(fields)) r[p] = p === "by" ? x.by ?? null : p === "day" ? x.day ?? null : hides(k, p, x) ? null : x.row[p] ?? null;
    return r;
  };
  const rowsOf = (k) => { const fields = fieldsOf(k); if (hides(k)) return []; return (isBuilt(k) ? standing(k) : map.things(k)).map((x) => rowOf(k, x, fields)); };
  const titled = new Map();
  /** The thing of a kind that goes by this name. */
  const named = (k, name) => {
    if (name == null || name === "") return null;
    if (isBuilt(k)) { const [key] = namesOf(k).at.get(fold(name)) ?? []; return key === undefined ? null : held.get(`${k}/${key}`); }
    if (!titled.has(k)) titled.set(k, new Map(map.things(k).map((x) => [fold(x._title), x])));
    return titled.get(k).get(fold(name)) ?? null;
  };

  const clock = { zone, now: at == null ? Date.parse(`${day}T12:00Z`) : Date.parse(at), day };
  const valueFor = (f, v, on = day) => (f.type === "date" && typeof v === "string" ? dayOf(v, on) ?? v : v);
  const same = (a, b) => (typeof a === "string" && typeof b === "string" ? fold(a) === fold(b) : a === b);
  const holds = (r, c, f, on = day) => {
    if (f.type === "time" && !["empty", "filled", "contains"].includes(c.op)) return timeHolds(r[c.property] ?? null, c, on);
    const x = r[c.property] ?? null, v = c.op === "in" ? c.value.map((y) => valueFor(f, y, on)) : valueFor(f, c.value, on);
    switch (c.op) {
      case "empty": return x === null || x === "";
      case "filled": return x !== null && x !== "";
      case "=": return x !== null && same(x, v);
      case "!=": return x === null || !same(x, v);
      case "in": return x !== null && v.some((y) => same(x, y));
      case "contains": return x !== null && fold(String(x)).includes(fold(String(v)));
      default: if (x === null || typeof x !== typeof v) return false; return c.op === "<" ? x < v : c.op === "<=" ? x <= v : c.op === ">" ? x > v : x >= v;
    }
  };
  /** A time beside a day is looked at as the day it is on; beside another time, as the moment it was. */
  const timeHolds = (x, c, on) => {
    if (x === null) return c.op === "!=";
    const cmp = (v) => { const d = dayOf(v, on); if (d) return x.slice(0, 10) < d ? -1 : x.slice(0, 10) > d ? 1 : 0; const t = timeOf(v, { ...clock, day: on }); return isTime(t) ? Math.sign(msOf(x) - msOf(t)) : null; };
    if (c.op === "in") return c.value.some((v) => cmp(v) === 0);
    const n = cmp(c.value); if (n === null) return c.op === "!=";
    return c.op === "=" ? n === 0 : c.op === "!=" ? n !== 0 : c.op === "<" ? n < 0 : c.op === "<=" ? n <= 0 : c.op === ">" ? n > 0 : n >= 0;
  };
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
    if (isBuilt(k)) return { file: "entered in Hubricon", as_of: day };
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
    if (ask.fields !== undefined) out.rows = out.rows.map((r) => ({ key: r.key, title: r.title, ...Object.fromEntries(ask.fields.map((p) => [p, r[p]])), ...(r.linked ? { linked: r.linked } : {}) }));
    return { ...out, hidden, from: from(k, (ask.fields ?? Object.keys(fields)).filter((p) => own(fields, p))) };
  }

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
        out[name] = !xs.length ? null : how === "sum" ? Math.round(sum * 1e6) / 1e6 : how === "avg" ? Math.round((sum / xs.length) * 1e6) / 1e6 : xs.reduce((a, v) => ((how === "min" ? byValue(v, a) < 0 : byValue(v, a) > 0) ? v : a));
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
      const found = isBuilt(k) ? [named(to, held.get(`${k}/${r.key}`)?.row[name])].filter(Boolean) : map.linked(map.get(k, r.key), name);
      return [name, found.slice(0, MOST.linked).map((x) => rowOf(to, x, fields))];
    })) }));
  }

  // ── Today ──
  /** A total over what goes with each thing, as one of its conditions. Money this person may not see adds up to nothing known, and holds for nobody. */
  function totalled(c) {
    const fields = fieldsOf(c.kind), by = new Map(), field = c.sum ? fields[c.sum] : { type: "number" }, blind = Boolean(c.sum) && hides(c.kind, c.sum);
    for (const r of rowsOf(c.kind)) { const k = fold(String(r[c.by] ?? "")); if (k) by.set(k, [...(by.get(k) ?? []), r]); }
    const of = (r, on) => { const rows = (by.get(fold(String(r.title ?? ""))) ?? []).filter((x) => (c.where ?? []).every((w) => holds(x, w, fields[w.property], on))); return c.sum ? Math.round(rows.reduce((t, x) => t + (x[c.sum] ?? 0), 0) * 1e6) / 1e6 : rows.length; };
    const beside = (n, v) => ({ "=": n === v, "!=": n !== v, "<": n < v, "<=": n <= v, ">": n > v, ">=": n >= v })[c.op];
    return { field, of, holds: (r, on) => { const v = typeof c.value === "number" ? c.value : r[c.value.property] ?? null; return !blind && v !== null && beside(of(r, on), v); } };
  }
  const shown = (f, v, p) => (v == null || v === "" ? `(no ${inWords(p)})` : f.type === "date" ? dayShort(v, day) : f.type === "time" ? `${v.slice(0, 10) === day ? "" : `${dayShort(v.slice(0, 10), day)}, `}${timeWords(v)}` : f.type === "number" ? (isMoney(f) ? `$${v.toLocaleString("en-US")}` : v.toLocaleString("en-US")) : typeof v === "boolean" ? (v ? "yes" : "no") : String(v));
  function today(days = 30) {
    const out = [];
    for (const t of manifest.today) {
      const fields = fieldsOf(t.kind), sums = t.when.filter(isTotal).map(totalled), plain = t.when.filter((c) => !isTotal(c));
      for (const r of rowsOf(t.kind)) for (let n = 0; n <= days; n += 1) {
        const on = addDays(day, n); if (!plain.every((c) => holds(r, c, fields[c.property], on)) || !sums.every((s) => s.holds(r, on))) continue;
        out.push({ day: on, on: n ? dayShort(on, day) : "Today", kind: t.kind, key: r.key, says: t.title.replace(/\{(\w+)\}/g, (_, p) => (p === "total" && sums.length ? shown(sums[0].field, sums[0].of(r, on), "total") : shown(fields[p], r[p], p))) }); break;
      }
    }
    return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  }

  // ── saving ──
  const valueIn = (k, p, v) => {
    const f = shape.kinds[k].fields[p], what = inWords(p);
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
    return hit ? hit._title ?? hit.name : t;   // the name as it stands on the map, whatever way it was typed
  };
  const free = (k, name, key) => ![...(namesOf(k).at.get(fold(name)) ?? [])].some((x) => x !== key);
  const put = (e) => { const n = namesOf(e.kind), was = held.get(`${e.kind}/${e.key}`); if (!was) n.n += 1; else if (!was.gone) n.at.get(fold(was.name))?.delete(e.key); held.set(`${e.kind}/${e.key}`, e); if (!e.gone) goesBy(n.at, e); };

  function save(ops) {
    if (!Array.isArray(ops) || !ops.length) no("hub.save takes a list: [{ do, kind, key, values }].");
    if (ops.length > MOST.ops) no(`One save holds at most ${MOST.ops} changes.`);
    const before = new Map(held), wasMade = made, touched = [], out = [];
    try {
      for (const [i, op] of ops.entries()) {
        if (!isObject(op)) no(`Change ${i + 1} is { do, kind, key, values }.`);
        const odd = Object.keys(op).find((x) => !OP.includes(x));
        if (odd) no(`Change ${i + 1}: "${odd}" isn't part of a change. The parts are do, kind, key, values.`);
        if (!["add", "edit", "remove"].includes(op.do)) no(`Change ${i + 1}: do is add, edit or remove.`);
        const k = op.kind;
        if (typeof k !== "string" || !own(shape.kinds, k)) no(`Change ${i + 1}: there is no kind ${String(k).slice(0, 40)}.`);
        if (!isBuilt(k)) no(`${shape.kinds[k].plural} come from the owner's files, and nothing here changes those.`, "role");
        const def = shape.kinds[k], values = op.values ?? {}, props = isObject(values) ? Object.keys(values) : no(`Change ${i + 1}: values is { property: value }.`);
        const bad = props.find((p) => !own(def.fields, p));
        if (bad) no(`${def.name} has no ${bad}. It has ${list(Object.keys(def.fields))}.`);
        const refused = mayDo(manifest, seat, op.do, k, props) ?? (props.some((p) => hides(k, p)) ? "Your role doesn't see that value, so it can't change it." : null);
        if (refused) no(refused, "role");
        const outside = own(reads, k) ? props.find((p) => !reads[k].includes(p)) : null;
        if (outside) no(`This piece doesn't read ${outside} of ${inWords(k)}, so it can't change it. Put it in reads.`, "undeclared");
        if (op.do === "add") {
          if (op.key !== undefined) no(`Change ${i + 1}: a new ${def.name.toLowerCase()} gets its key from Hubricon.`);
          const row = {};
          for (const p of Object.keys(def.fields)) row[p] = own(values, p) ? valueIn(k, p, values[p]) : null;
          let name = row[def.keyProp];
          if (name == null) { let n = namesOf(k).n + 1; while (!free(k, `${def.name} ${n}`)) n += 1; name = row[def.keyProp] = `${def.name} ${n}`; }
          if (!free(k, name)) no(`There is already a ${def.name.toLowerCase()} called ${name}.`, "name");
          made += 1;
          const e = marked({ kind: k, key: newKey(made), name, row, by: me.name ?? null, day, made_at: at, gone: false });
          put(e); touched.push(e); out.push(e);
          continue;
        }
        const e = typeof op.key === "string" ? held.get(`${k}/${op.key}`) : null;
        if (!e || e.gone) no(`That ${def.name.toLowerCase()} isn't here any more. Read them again.`, "changed");
        if (props.some((p) => hides(k, p, e))) no("Your role doesn't see that value, so it can't change it.", "role");
        if (op.do === "remove") { const g = { ...e, gone: true }; put(g); touched.push(g); continue; }
        if (!props.length) no(`Change ${i + 1}: say what changes, in values.`);
        const was = isObject(op.was) ? op.was : {}, unsaid = props.find((p) => !own(was, p));
        if (unsaid) no(`Read this ${def.name.toLowerCase()} before changing its ${inWords(unsaid)}: a change says what it was.`, "changed");
        const moved = props.find((p) => (was[p] ?? null) !== (e.row[p] ?? null));
        if (moved) no(`Somebody changed the ${inWords(moved)} of ${e.name} since you opened this. Look at it again first.`, "changed");
        const row = { ...e.row };
        for (const p of props) row[p] = valueIn(k, p, values[p]);
        if (row[def.keyProp] == null) no(`${def.name} needs its ${inWords(def.keyProp)}.`, "value");
        const name = row[def.keyProp];
        if (!free(k, name, e.key)) no(`There is already a ${def.name.toLowerCase()} called ${name}.`, "name");
        const now = marked({ ...e, name, row });
        put(now); touched.push(now); out.push(now);
        // what names it follows it
        if (name !== e.name) for (const [k2, d] of Object.entries(shape.kinds)) if (d.built) for (const [p, to] of Object.entries(d.links ?? {})) if (to === k) for (const x of standing(k2)) if (x.row[p] != null && fold(x.row[p]) === fold(e.name)) { const y = { ...x, row: { ...x.row, [p]: name }, ...(p === d.keyProp ? { name } : {}) }; put(y); touched.push(y); followed.add(`${y.kind}/${y.key}`); }
      }
    } catch (err) { held.clear(); names.clear(); for (const [a, b] of before) held.set(a, b); made = wasMade; throw err; }
    const keys = new Set(touched.map((e) => `${e.kind}/${e.key}`));
    return { rows: out.filter((e, i) => out.findIndex((x) => x.key === e.key && x.kind === e.kind) === i).map((e) => held.get(`${e.kind}/${e.key}`)).filter((e) => !e.gone).map((e) => ({ kind: e.kind, ...(own(reads, e.kind) ? rowOf(e.kind, e, fieldsOf(e.kind)) : { key: e.key, title: e.name }) })), n: keys.size };
  }

  return {
    read, save, today, shape,
    readAll(asks) { if (!Array.isArray(asks) || !asks.length) no("hub.read takes a read, or a list of them."); if (asks.length > MOST.asks) no(`One trip holds at most ${MOST.asks} reads.`); return asks.map(read); },
    replay(saves) { if (!Array.isArray(saves) || saves.length > 200) no("That is more than one trial holds. Open the draft again to start over."); for (const ops of saves) save(ops); },
    /** For the store: what each thing touched was expected to be, what it is now, and both sides for the history. */
    get change() {
      const expect = [], puts = [], changes = [];
      for (const [id, e] of held) {
        const was = first.get(id) ?? null;
        if (e === was || (!was && e.gone)) continue;
        expect.push({ kind: e.kind, key: e.key, rev: was?.rev ?? null });
        puts.push(e); changes.push({ kind: e.kind, key: e.key, ...(followed.has(id) ? { followed: true } : {}), before: was ? { name: was.name, row: was.row, by: was.by, day: was.day, made_at: was.made_at, ...(was.books ? { books: was.books } : {}) } : null, after: e.gone ? null : { name: e.name, row: e.row } });
      }
      return { expect, puts, changes };
    },
  };
}
/** Every kind that pieces brought: what this one keeps and reads, and what names either. */
export const builtIn = (manifest, others) => [...new Set([...others, manifest].flatMap((m) => m.adds.map((k) => k.id)))];
