/**
 * What may not be saved, whichever button it comes from (docs/build/BUILDER.md, section 2). A piece says it once, in its manifest, and the server holds it on every
 * road in: a form, a move on a plan, a sheet, an example, another piece, a change to the other end of a link, an undo, and Turn it on.
 *
 *   rules: [{ kind: "job_bar", never: [{ property: "bar.cert", op: "empty" }], say: "A bar with no cert can't be put in a job.", ask: ["office"] }]
 *
 * never: 1 to 6 conditions, as `where` has them, that may not all be true of one thing at once. A property is one of its own, or `link.property` of the thing one of its links
 * names; a condition may be a total over what goes with it, as in Today. ask left out: refused, to the owner too. With ask it is asked first, outside the piece, and only the
 * owner and those roles can say yes.
 *
 *   checkRules(raw, { adds, fieldsOf, readsOf, total, roles, open_to, no })     -> the rules tidied; no(words) for each thing wrong
 *   holderOf({ map, shape, manifests, clock })   -> null where there is none, else { broken({ before, after, touched, seat }) -> [{ rule, e, by, blind }] }
 *        before, after: sideOf(entries), or anything with its get, standing and named. touched: ids, `kind/key`. e: the thing that would break it, by: the touched thing it
 *        comes from, blind: it turns on something this person may not see, so whether it breaks isn't told
 *   sideOf(entries, map)          a set of entries as the holder looks at one
 *   ruleSaid(rule, roles)         who may say yes to it, in words
 *
 * What was so before a rule was made stays as it is and can be changed in every other way: a rule is broken by a save that makes it so, or that changes what
 * the rule looks at and leaves it so. A link nothing is filled in for says nothing. A name that nothing goes by has nothing filled in, so "empty" is true of it.
 */
import { fold } from "../ontology.js";
import { conditionSay, isTotal, shapeOf, signFields, STAMPS } from "./manifest.js";
import { valueOdd } from "./rules_stand.js";
import { whereOf } from "./where.js";

const own = (o, k) => typeof k === "string" && Object.hasOwn(o ?? {}, k), isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x), idOf = (e) => `${e.kind}/${e.key}`;
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}` : xs[0] ?? "");
/** Every property a rule looks at on the thing itself or over a link, each once. */
const looksAt = (r) => [...new Set(r.never.flatMap((c) => [...(isTotal(c) ? [] : [c.property]), ...(isObject(c.value) ? [c.value.property] : [])]))];
export const ruleSaid = (r, roles) => (r.ask ? `Hubricon asks first, and only ${list(["you", ...r.ask.map((x) => roles[x].name)])} can say yes` : "Hubricon refuses it, whoever saves it and wherever it is saved from");

/** A value the property can never have holds nothing, and would hold it in silence. */
const never_ = (where, c, f) => { const s = f && valueOdd(f, c); return s ? `${where} looks at ${c.property}, and ${s}.` : null; };

export function checkRules(raw, { adds, fieldsOf, readsOf, total, roles, open_to, no }) {
  const out = [];
  for (const [i, r] of raw.entries()) {
    const at = `rules[${i}]`; if (!isObject(r)) { no(`${at} is { kind, never, say, ask }.`); continue; }
    for (const f of Object.keys(r)) if (!["kind", "never", "say", "ask"].includes(f)) no(`${at}.${f} isn't a field of a rule. They are kind, never, say, ask.`);
    const k = adds.find((x) => x.id === r.kind); if (!k) { no(`${at}.kind is one this piece adds. A rule about another piece's kind goes in that piece.`); continue; }
    const fields = { ...k.properties, ...STAMPS, ...signFields(k) }, shut = [];
    for (const [l, to] of Object.entries(k.links ?? {})) { const reads = readsOf(to); for (const [p, f] of Object.entries(fieldsOf(to) ?? {})) { if (!reads || reads.includes(p)) fields[`${l}.${p}`] = f; else shut.push(`${l}.${p}`); } }
    if (!Array.isArray(r.never) || !r.never.length || r.never.length > 6) { no(`${at}.never is 1 to 6 conditions that may not all be true of one ${r.kind} at once.`); continue; }
    let good = true; for (const [j, c] of r.never.entries()) {
      const where = `${at}.never[${j}]`, unread = [c?.property, c?.value?.property].find((p) => shut.includes(p)); if (unread) { const [l, p] = unread.split("."); no(`${where}: put ${p} of ${k.links[l]} in reads first.`); good = false; continue; }
      const s = isTotal(c) ? total(c, where, fields, r.kind) : conditionSay(c, fields, where, { two: true }) ?? never_(where, c, fields[c.property]); if (s) { no(s); good = false; continue; }
      if (isTotal(c)) { const their = { ...fieldsOf(c.kind), ...STAMPS }; for (const [n, w] of (c.where ?? []).entries()) { const odd = never_(`${where}.where[${n}]`, w, their[w.property]); if (odd) { no(odd); good = false; } } }
    }
    if (typeof r.say !== "string" || !r.say.trim() || r.say.length > 200) { no(`${at}.say is what somebody reads when it is refused, in under 200 characters: "A bar with no cert can't be put in a job."`); continue; }
    let ask; if (r.ask !== undefined) { ask = roles(r.ask, `${at}.ask`); const out_ = ask.filter((x) => !open_to.includes(x)); if (out_.length) no(`${at}: ${out_.join(" and ")} may say yes but may not open it. Add them to open_to.`); }
    const say = r.say.trim(); if (out.some((x) => x.say === say)) { no(`${at}: another rule says the same words. One rule holds one thing.`); continue; }
    if (good) out.push({ kind: r.kind, never: r.never, say, ...(ask ? { ask } : {}) });
  }
  if (out.length > 20) no("rules: at most 20.");
  return out;
}

/** The rules a change made straight in the store has to keep: an undo, a sheet taken back out, a version going on. rows, puts: entries. -> [{ rule, e, by, blind }] */
export function brokenBy({ map, manifests, clock, rows, puts, seat = null }) {
  const holder = manifests.some((m) => m.rules?.length) ? holderOf({ map, shape: shapeOf(map, manifests), manifests, clock }) : null; if (!holder || !puts.length) return [];
  const by = new Map(rows.map((e) => [idOf(e), e])), before = sideOf([...by.values()], map); for (const e of puts) by.set(idOf(e), e); return holder.broken({ before, after: sideOf([...by.values()], map), touched: puts.map(idOf), seat });
}
export function sideOf(entries, map) {
  const by = new Map(entries.map((e) => [idOf(e), e])), names = new Map(), titles = new Map();
  const standing = (k) => entries.filter((e) => e.kind === k && !e.gone);
  return { get: (id) => by.get(id), standing, named(e, p, to) {
    const name = e.row[p]; if (name == null || name === "") return null; if (own(map.kinds, to)) { if (!titles.has(to)) titles.set(to, new Map(map.things(to).map((x) => [fold(x._title), x]))); return titles.get(to).get(fold(name)) ?? null; }
    const tied = e.ties?.[p] && by.get(`${to}/${e.ties[p]}`); if (tied) return tied.gone ? null : tied; if (!names.has(to)) names.set(to, new Map(standing(to).map((x) => [fold(x.name), x]))); return names.get(to).get(fold(name)) ?? null;
  } };
}

export function holderOf({ map, shape, manifests, clock }) {
  const rules = manifests.flatMap((m) => m.rules ?? []); if (!rules.length) return null;
  const { passes } = whereOf(clock), kinds = shape.kinds, isBuilt = (k) => kinds[k]?.built === true, fieldsOf = (k) => ({ ...shape.propertiesOf(k), ...(isBuilt(k) ? { ...STAMPS, ...signFields(kinds[k]) } : {}) });
  const plain = (k, x, p) => (!x ? null : !isBuilt(k) ? x[p] ?? null : own(x.row, p) ? x.row[p] : p === "by" ? x.by ?? null : p === "day" ? x.day ?? null : /_(by|at)$/.test(p) ? x.signed?.[p.slice(0, -3)]?.[p.slice(-2)] ?? null : null);
  /** What a rule sees of one thing: { v: { [property]: value }, seen: the same with which thing each link names, none: a link nothing is filled in for }. */
  const view = (r, e, side) => {
    const v = {}, seen = [], ends = {}, links = kinds[r.kind].links ?? {}, none = new Set();
    for (const at of looksAt(r)) {
      const [l, p] = at.split("."); if (p === undefined) { v[at] = plain(r.kind, e, l); seen.push(v[at]); continue; }
      if (e.row[l] == null || e.row[l] === "") { none.add(at); v[at] = null; seen.push(null); continue; }
      const to = links[l], t = own(kinds, to) ? side.named(e, l, to) : null; ends[l] = t; v[at] = plain(to, t, p); seen.push([v[at], t ? t.key ?? t._key : fold(e.row[l])]);
    }
    return { v, none, ends, seen: JSON.stringify(seen) };
  };
  const sums = new Map();
  /** A total over what goes with it, on one side. */
  const totalOf = (r, c, e, side) => {
    const at = sums.get(side) ?? sums.set(side, new Map()).get(side), id = JSON.stringify([c.sum ?? 1, c.kind, c.by, c.where ?? []]); if (!at.has(id)) {
      const by = new Map(), fields = own(kinds, c.kind) ? fieldsOf(c.kind) : {}; for (const x of side.standing(c.kind)) { const t = x.row[c.by] == null ? null : side.named(x, c.by, r.kind); if (!t) continue; const row = Object.fromEntries(Object.keys(fields).map((p) => [p, plain(c.kind, x, p)])); if ((c.where ?? []).every((w) => passes(row, w, fields[w.property]))) by.set(t.key, (by.get(t.key) ?? 0) + (c.sum ? row[c.sum] ?? 0 : 1)); }
      at.set(id, by);
    }
    return Math.round((at.get(id).get(e.key) ?? 0) * 1e6) / 1e6;
  };
  const beside = (n, op, v) => ({ "=": n === v, "!=": n !== v, "<": n < v, "<=": n <= v, ">": n > v, ">=": n >= v })[op];
  const fieldAt = (k, at) => { const [l, p] = at.split("."); return p === undefined ? fieldsOf(k)[l] : own(kinds, kinds[k].links[l]) ? fieldsOf(kinds[k].links[l])[p] ?? { type: "text" } : { type: "text" }; };
  /** { holds: all of it is true of this thing, seen, over: how far each total is past what it may be } */
  const look = (r, e, side) => {
    const { v, none, ends, seen } = view(r, e, side), over = []; let all = true;
    for (const c of r.never) {
      if (isTotal(c)) { const n = totalOf(r, c, e, side), top = isObject(c.value) ? v[c.value.property] : c.value; over.push(top == null ? null : n - top); if (top == null || !beside(n, c.op, top)) all = false; continue; }
      if (none.has(c.property) || (isObject(c.value) && none.has(c.value.property)) || !passes(v, c, fieldAt(r.kind, c.property))) all = false;
    }
    return { holds: all, seen, over, v, ends };
  };
  /** A total that is past its limit already may come back towards it, and go no further. */
  const worse = (r, was, is) => r.never.filter(isTotal).some((c, i) => { const [a, b] = [was.over[i], is.over[i]]; return a === null || b === null ? a !== b : /^>/.test(c.op) ? b > a : /^</.test(c.op) ? b < a : a !== b; });
  return { rules, broken({ before, after, touched, seat = null }) {
    const out = [], live = touched.map((id) => after.get(id)).filter(Boolean); sums.clear();
    for (const r of rules) {
      if (!own(kinds, r.kind)) continue;
      const cand = new Map(live.filter((e) => e.kind === r.kind && !e.gone).map((e) => [idOf(e), idOf(e)])), links = kinds[r.kind].links ?? {}, over = new Set(looksAt(r).filter((p) => p.includes(".")).map((p) => p.split(".")[0]));
      // the other end was changed: everything of this kind that names it is looked at too. One taken away breaks nothing by going
      for (const l of over) { const ends = new Map(live.filter((e) => e.kind === links[l] && !e.gone).map((e) => [e.key, idOf(e)])); if (ends.size) for (const x of after.standing(r.kind)) if (!cand.has(idOf(x)) && x.row[l] != null) { const t = after.named(x, l, links[l]); if (t && ends.has(t.key)) cand.set(idOf(x), ends.get(t.key)); } }
      // of all that a total counts, it comes from the last: what is not in the total is no part of why
      const counted = new Set(), counts = (c, x) => !x.gone && (c.sum ? x.row[c.sum] : 1) && (c.where ?? []).every((w) => passes(Object.fromEntries(Object.keys(fieldsOf(c.kind)).map((p) => [p, plain(c.kind, x, p)])), w, fieldsOf(c.kind)[w.property]));
      for (const c of r.never.filter(isTotal)) for (const e of live) if (e.kind === c.kind) for (const [x, side] of [[e, after], [before.get(idOf(e)), before]]) { const t = x?.row[c.by] == null ? null : side.named(x, c.by, r.kind), id = t && idOf(t); if (!id || !after.get(id) || after.get(id).gone) continue; if (side === after && (!cand.has(id) || counted.has(id)) && counts(c, x)) { cand.set(id, idOf(e)); counted.add(id); } else if (!cand.has(id)) { cand.set(id, idOf(e)); counted.add(id); } }
      for (const [id, by] of cand) {
        const e = after.get(id), is = look(r, e, after), had = before.get(id), was = had && !had.gone ? look(r, had, before) : null, changed = !was || was.seen !== is.seen || worse(r, was, is); if (!changed) continue;
        // it turns on something they may not see: saying whether it breaks would tell them what that is
        const hid = seat && seat.role !== "owner" && (looksAt(r).some((p) => { const [l, q] = p.split("."); const to = links[l]; return q === undefined ? is.v[p] != null && shape.hides(seat, r.kind, l, e) : isBuilt(to) ? is.v[p] != null && shape.hides(seat, to, q, is.ends[l]) : e.row[l] != null && own(kinds, to) && shape.hides(seat, to, q); }) || r.never.some((c) => isTotal(c) && [c.sum, ...(c.where ?? []).map((w) => w.property)].some((p) => p && shape.hides(seat, c.kind, p))));
        if (hid) out.push({ rule: r, e, by, blind: true }); else if (is.holds) out.push({ rule: r, e, by, blind: false });
      }
    }
    return out;
  } };
}
